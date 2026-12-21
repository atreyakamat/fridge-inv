from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.storage import Box, BoxResponsibility, BoxStatus, Fridge, Tray, Unit
from app.services.activity import log_activity

UNIT_ROWS = ("A", "B", "C", "D", "E")
UNIT_COLS = (1, 2, 3, 4, 5)
TRAY_NUMBERS = (1, 2, 3, 4)
BOX_NUMBERS = (1, 2, 3, 4)


def generate_fridge_structure(db: Session, fridge: Fridge, *, is_demo: bool = False) -> dict[str, int]:
    """Automatically generate 25 units, 100 trays, and 400 boxes for a fridge."""
    unit_count = 0
    tray_count = 0
    box_count = 0

    for row in UNIT_ROWS:
        for col in UNIT_COLS:
            unit_code = f"{row}{col}"
            unit = Unit(
                fridge_id=fridge.id,
                code=unit_code,
                location_code=f"{fridge.code}-{unit_code}",
                row_label=row,
                col_number=col,
            )
            db.add(unit)
            db.flush()
            unit_count += 1

            for tray_num in TRAY_NUMBERS:
                tray_code = f"T{tray_num}"
                tray = Tray(
                    unit_id=unit.id,
                    code=tray_code,
                    location_code=f"{fridge.code}-{unit_code}-{tray_code}",
                    tray_number=tray_num,
                )
                db.add(tray)
                db.flush()
                tray_count += 1

                for box_num in BOX_NUMBERS:
                    box_code = f"B{box_num}"
                    box = Box(
                        fridge_id=fridge.id,
                        unit_id=unit.id,
                        tray_id=tray.id,
                        code=box_code,
                        location_code=f"{fridge.code}-{unit_code}-{tray_code}-{box_code}",
                        box_number=box_num,
                        status=BoxStatus.EMPTY,
                        is_demo=is_demo,
                    )
                    db.add(box)
                    box_count += 1

    db.flush()
    return {"units": unit_count, "trays": tray_count, "boxes": box_count}


def count_active_batches_in_box(db: Session, box_id: int) -> int:
    stmt = select(func.count(SampleBatch.id)).where(
        SampleBatch.box_id == box_id,
        SampleBatch.status == SampleBatchStatus.ACTIVE,
    )
    return int(db.execute(stmt).scalar_one())


def count_active_batches_in_fridge(db: Session, fridge_id: int) -> int:
    stmt = (
        select(func.count(SampleBatch.id))
        .join(Box, SampleBatch.box_id == Box.id)
        .where(
            Box.fridge_id == fridge_id,
            SampleBatch.status == SampleBatchStatus.ACTIVE,
        )
    )
    return int(db.execute(stmt).scalar_one())


def recalculate_box_status(db: Session, box: Box) -> BoxStatus:
    """Recalculate a box's status strictly from its active sample batches.

    - >= 1 active batch -> OCCUPIED
    - 0 active batches and currently OCCUPIED -> EMPTY
    - 0 active batches and RESERVED/UNAVAILABLE -> unchanged
    """
    active_count = count_active_batches_in_box(db, box.id)
    if active_count > 0:
        box.status = BoxStatus.OCCUPIED
    elif box.status == BoxStatus.OCCUPIED:
        box.status = BoxStatus.EMPTY
    db.flush()
    return box.status


def generate_next_batch_code(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"SB-{year}-"
    stmt = select(SampleBatch.batch_code).where(SampleBatch.batch_code.like(f"{prefix}%"))
    existing = db.execute(stmt).scalars().all()
    max_num = 0
    for code in existing:
        tail = code.removeprefix(prefix)
        if tail.isdigit():
            max_num = max(max_num, int(tail))
    return f"{prefix}{max_num + 1:04d}"


def move_box_contents(
    db: Session,
    *,
    source_box: Box,
    target_box: Box,
    actor_id: int,
    copy_responsibilities: bool = True,
    release_source_responsibilities: bool = True,
    note: str | None = None,
) -> dict[str, int]:
    """Atomically move all active sample batches from source_box to target_box."""
    if source_box.id == target_box.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source and destination boxes must be different",
        )
    if target_box.status == BoxStatus.UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Destination box {target_box.location_code} is unavailable",
        )

    active_batches = (
        db.execute(
            select(SampleBatch).where(
                SampleBatch.box_id == source_box.id,
                SampleBatch.status == SampleBatchStatus.ACTIVE,
            )
        )
        .scalars()
        .all()
    )
    if not active_batches:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Source box {source_box.location_code} has no active sample batches to move",
        )

    prev_source_status = source_box.status.value
    prev_target_status = target_box.status.value
    moved_codes: list[str] = []

    for batch in active_batches:
        batch.box_id = target_box.id
        moved_codes.append(batch.batch_code)
        log_activity(
            db,
            action="SAMPLE_MOVED",
            entity_type="sample_batch",
            entity_id=batch.id,
            entity_label=batch.batch_code,
            description=f"Moved sample batch {batch.batch_code} from {source_box.location_code} to {target_box.location_code}"
            + (f" ({note})" if note else ""),
            previous_value={"box_id": source_box.id, "box_code": source_box.location_code},
            new_value={"box_id": target_box.id, "box_code": target_box.location_code},
            performed_by_id=actor_id,
        )

    if copy_responsibilities:
        existing_target_user_ids = {r.user_id for r in target_box.responsibilities}
        for resp in list(source_box.responsibilities):
            if resp.user_id not in existing_target_user_ids:
                db.add(
                    BoxResponsibility(
                        box_id=target_box.id,
                        user_id=resp.user_id,
                        assigned_by_id=actor_id,
                    )
                )
    if release_source_responsibilities:
        for resp in list(source_box.responsibilities):
            db.delete(resp)

    db.flush()
    recalculate_box_status(db, source_box)
    recalculate_box_status(db, target_box)

    log_activity(
        db,
        action="BOX_CONTENTS_MOVED",
        entity_type="box",
        entity_id=source_box.id,
        entity_label=source_box.location_code,
        description=f"Transferred {len(moved_codes)} batch(es) from {source_box.location_code} to {target_box.location_code}",
        previous_value={"status": prev_source_status, "batch_codes": moved_codes},
        new_value={"status": source_box.status.value, "moved_to": target_box.location_code},
        performed_by_id=actor_id,
    )
    log_activity(
        db,
        action="BOX_CONTENTS_RECEIVED",
        entity_type="box",
        entity_id=target_box.id,
        entity_label=target_box.location_code,
        description=f"Received {len(moved_codes)} batch(es) from {source_box.location_code}",
        previous_value={"status": prev_target_status},
        new_value={"status": target_box.status.value, "batch_codes": moved_codes},
        performed_by_id=actor_id,
    )
    return {"moved_batches": len(moved_codes)}
