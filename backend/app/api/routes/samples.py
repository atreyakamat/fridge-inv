import math

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import serialize_sample_batch
from app.core.deps import get_current_user, require_lab_or_admin
from app.db.session import get_db
from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.storage import Box, BoxResponsibility, BoxStatus, Tray, Unit
from app.models.user import User, UserRole
from app.schemas.sample import (
    OverlapWarning,
    PaginatedSamplesOut,
    SampleBatchCreate,
    SampleBatchOut,
    SampleBatchTransferRequest,
    SampleBatchUpdate,
)
from app.services.activity import log_activity
from app.services.serial import find_overlapping_batches, serial_matches_query
from app.services.storage import generate_next_batch_code, recalculate_box_status

router = APIRouter(prefix="/samples", tags=["Samples"])


def _load_batch(db: Session, batch_id: int) -> SampleBatch:
    batch = (
        db.execute(
            select(SampleBatch)
            .options(
                joinedload(SampleBatch.box).joinedload(Box.fridge),
                joinedload(SampleBatch.box).joinedload(Box.unit),
                joinedload(SampleBatch.box).joinedload(Box.tray),
                joinedload(SampleBatch.box)
                .joinedload(Box.responsibilities)
                .joinedload(BoxResponsibility.user),
                joinedload(SampleBatch.added_by),
                joinedload(SampleBatch.responsible_user),
            )
            .where(SampleBatch.id == batch_id)
        )
        .unique()
        .scalar_one_or_none()
    )
    if batch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample batch not found")
    return batch


def _ensure_can_manage_sample(current_user: User, batch: SampleBatch) -> None:
    if current_user.role == UserRole.ADMIN:
        return
    if current_user.role not in (UserRole.LAB_USER, UserRole.MEMBER):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Read-only access")
    box_resp_ids = {r.user_id for r in batch.box.responsibilities}
    if (
        batch.added_by_id == current_user.id
        or batch.responsible_user_id == current_user.id
        or current_user.id in box_resp_ids
    ):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to modify this sample batch",
    )


def _to_warnings(batches: list[SampleBatch]) -> list[OverlapWarning]:
    return [
        OverlapWarning(
            batch_id=b.id,
            batch_code=b.batch_code,
            serial_from=b.serial_from,
            serial_to=b.serial_to,
            box_location_code=b.box.location_code,
            source_project=b.source_project,
        )
        for b in batches
    ]


@router.get("/check-overlap", response_model=list[OverlapWarning])
def check_serial_overlap(
    serial_from: str = Query(..., min_length=1),
    serial_to: str = Query(..., min_length=1),
    exclude_batch_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OverlapWarning]:
    overlaps = find_overlapping_batches(
        db,
        serial_from=serial_from,
        serial_to=serial_to,
        exclude_batch_id=exclude_batch_id,
    )
    return _to_warnings(overlaps)


@router.get("", response_model=PaginatedSamplesOut)
def list_samples(
    search: str | None = Query(default=None),
    fridge_id: int | None = Query(default=None),
    box_id: int | None = Query(default=None),
    status_filter: SampleBatchStatus | None = Query(default=None, alias="status"),
    sample_type: str | None = Query(default=None),
    source_project: str | None = Query(default=None),
    added_by_id: int | None = Query(default=None),
    responsible_user_id: int | None = Query(default=None),
    sort_by: str = Query(default="date_stored"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedSamplesOut:
    stmt = (
        select(SampleBatch)
        .join(Box, SampleBatch.box_id == Box.id)
        .join(Unit, Box.unit_id == Unit.id)
        .join(Tray, Box.tray_id == Tray.id)
        .options(
            joinedload(SampleBatch.box).joinedload(Box.fridge),
            joinedload(SampleBatch.box).joinedload(Box.unit),
            joinedload(SampleBatch.box).joinedload(Box.tray),
            joinedload(SampleBatch.box)
            .joinedload(Box.responsibilities)
            .joinedload(BoxResponsibility.user),
            joinedload(SampleBatch.added_by),
            joinedload(SampleBatch.responsible_user),
        )
    )

    if fridge_id is not None:
        stmt = stmt.where(Box.fridge_id == fridge_id)
    if box_id is not None:
        stmt = stmt.where(SampleBatch.box_id == box_id)
    if status_filter is not None:
        stmt = stmt.where(SampleBatch.status == status_filter)
    if sample_type and sample_type.strip():
        stmt = stmt.where(SampleBatch.sample_type.ilike(f"%{sample_type.strip()}%"))
    if source_project and source_project.strip():
        stmt = stmt.where(SampleBatch.source_project.ilike(f"%{source_project.strip()}%"))
    if added_by_id is not None:
        stmt = stmt.where(SampleBatch.added_by_id == added_by_id)
    if responsible_user_id is not None:
        stmt = stmt.where(SampleBatch.responsible_user_id == responsible_user_id)

    sort_map = {
        "batch_code": SampleBatch.batch_code,
        "date_stored": SampleBatch.date_stored,
        "source_project": SampleBatch.source_project,
        "status": SampleBatch.status,
        "created_at": SampleBatch.created_at,
    }
    sort_col = sort_map.get(sort_by, SampleBatch.date_stored)
    order_fn = desc if sort_dir.lower() == "desc" else asc
    stmt = stmt.order_by(order_fn(sort_col), desc(SampleBatch.id))

    if search and search.strip():
        q = search.strip()
        pattern = f"%{q}%"
        candidates = db.execute(stmt).unique().scalars().all()
        filtered = [
            b
            for b in candidates
            if (
                q.lower() in b.batch_code.lower()
                or q.lower() in b.source_project.lower()
                or (b.sample_type and q.lower() in b.sample_type.lower())
                or q.lower() in b.box.location_code.lower()
                or serial_matches_query(q, b.serial_from, b.serial_to)
                or (b.notes and q.lower() in b.notes.lower())
            )
        ]
        total = len(filtered)
        start = (page - 1) * page_size
        page_items = filtered[start : start + page_size]
    else:
        count_stmt = select(func.count(SampleBatch.id)).join(Box, SampleBatch.box_id == Box.id)
        if fridge_id is not None:
            count_stmt = count_stmt.where(Box.fridge_id == fridge_id)
        if box_id is not None:
            count_stmt = count_stmt.where(SampleBatch.box_id == box_id)
        if status_filter is not None:
            count_stmt = count_stmt.where(SampleBatch.status == status_filter)
        if sample_type and sample_type.strip():
            count_stmt = count_stmt.where(SampleBatch.sample_type.ilike(f"%{sample_type.strip()}%"))
        if source_project and source_project.strip():
            count_stmt = count_stmt.where(SampleBatch.source_project.ilike(f"%{source_project.strip()}%"))
        if added_by_id is not None:
            count_stmt = count_stmt.where(SampleBatch.added_by_id == added_by_id)
        if responsible_user_id is not None:
            count_stmt = count_stmt.where(SampleBatch.responsible_user_id == responsible_user_id)
        total = int(db.execute(count_stmt).scalar_one())
        page_items = db.execute(stmt.offset((page - 1) * page_size).limit(page_size)).unique().scalars().all()

    return PaginatedSamplesOut(
        items=[serialize_sample_batch(b) for b in page_items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/{batch_id}", response_model=SampleBatchOut)
def get_sample(
    batch_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SampleBatchOut:
    batch = _load_batch(db, batch_id)
    overlaps = find_overlapping_batches(
        db,
        serial_from=batch.serial_from,
        serial_to=batch.serial_to,
        exclude_batch_id=batch.id,
    ) if batch.status == SampleBatchStatus.ACTIVE else []
    return serialize_sample_batch(batch, overlap_warnings=_to_warnings(overlaps))


@router.post("", response_model=SampleBatchOut, status_code=status.HTTP_201_CREATED)
def create_sample(
    payload: SampleBatchCreate,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> SampleBatchOut:
    box = (
        db.execute(
            select(Box).options(joinedload(Box.responsibilities)).where(Box.id == payload.box_id)
        )
        .unique()
        .scalar_one_or_none()
    )
    if box is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected box not found")
    if box.status == BoxStatus.UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Box {box.location_code} is unavailable and cannot accept samples",
        )

    serial_from = payload.serial_from.strip()
    serial_to = payload.serial_to.strip()

    overlaps = find_overlapping_batches(db, serial_from=serial_from, serial_to=serial_to)
    warnings = _to_warnings(overlaps)
    if warnings and not payload.allow_overlap:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": "Overlapping or duplicate serial range detected with existing active sample batch(es).",
                "overlaps": [w.model_dump() for w in warnings],
            },
        )

    resp_user_id = payload.responsible_user_id
    if resp_user_id is not None:
        resp_user = db.get(User, resp_user_id)
        if resp_user is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Responsible user not found")

    prev_box_status = box.status.value
    batch_code = generate_next_batch_code(db)
    batch = SampleBatch(
        batch_code=batch_code,
        box_id=box.id,
        serial_from=serial_from,
        serial_to=serial_to,
        source_project=payload.source_project.strip(),
        sample_type=payload.sample_type.strip() if payload.sample_type else None,
        date_stored=payload.date_stored,
        added_by_id=current_user.id,
        responsible_user_id=resp_user_id,
        notes=payload.notes.strip() if payload.notes else None,
        status=SampleBatchStatus.ACTIVE,
        is_demo=False,
    )
    db.add(batch)
    db.flush()

    if payload.assign_responsible_to_box:
        target_resp_id = resp_user_id or current_user.id
        existing_resp_ids = {r.user_id for r in box.responsibilities}
        if target_resp_id not in existing_resp_ids:
            db.add(BoxResponsibility(box_id=box.id, user_id=target_resp_id, assigned_by_id=current_user.id))

    recalculate_box_status(db, box)

    log_activity(
        db,
        action="SAMPLE_CREATED",
        entity_type="sample_batch",
        entity_id=batch.id,
        entity_label=batch.batch_code,
        description=f"Registered sample batch {batch.batch_code} ({serial_from}–{serial_to}) in box {box.location_code}",
        new_value={
            "batch_code": batch.batch_code,
            "box_code": box.location_code,
            "serial_from": serial_from,
            "serial_to": serial_to,
            "source_project": batch.source_project,
            "overlap_acknowledged": bool(warnings),
        },
        performed_by_id=current_user.id,
    )
    if prev_box_status != box.status.value:
        log_activity(
            db,
            action="BOX_STATUS_CHANGED",
            entity_type="box",
            entity_id=box.id,
            entity_label=box.location_code,
            description=f"Box {box.location_code} status changed from {prev_box_status} to {box.status.value}",
            previous_value={"status": prev_box_status},
            new_value={"status": box.status.value},
            performed_by_id=current_user.id,
        )
    db.commit()

    return serialize_sample_batch(_load_batch(db, batch.id), overlap_warnings=warnings)


@router.patch("/{batch_id}", response_model=SampleBatchOut)
def update_sample(
    batch_id: int,
    payload: SampleBatchUpdate,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> SampleBatchOut:
    batch = _load_batch(db, batch_id)
    _ensure_can_manage_sample(current_user, batch)

    new_from = payload.serial_from.strip() if payload.serial_from is not None else batch.serial_from
    new_to = payload.serial_to.strip() if payload.serial_to is not None else batch.serial_to

    warnings: list[OverlapWarning] = []
    if batch.status == SampleBatchStatus.ACTIVE and (new_from != batch.serial_from or new_to != batch.serial_to):
        overlaps = find_overlapping_batches(db, serial_from=new_from, serial_to=new_to, exclude_batch_id=batch.id)
        warnings = _to_warnings(overlaps)
        if warnings and not payload.allow_overlap:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "message": "Overlapping or duplicate serial range detected with existing active sample batch(es).",
                    "overlaps": [w.model_dump() for w in warnings],
                },
            )

    prev = {
        "serial_from": batch.serial_from,
        "serial_to": batch.serial_to,
        "source_project": batch.source_project,
        "sample_type": batch.sample_type,
        "date_stored": batch.date_stored.isoformat(),
        "responsible_user_id": batch.responsible_user_id,
        "notes": batch.notes,
    }

    batch.serial_from = new_from
    batch.serial_to = new_to
    if payload.source_project is not None:
        batch.source_project = payload.source_project.strip()
    if payload.sample_type is not None:
        batch.sample_type = payload.sample_type.strip() or None
    if payload.date_stored is not None:
        batch.date_stored = payload.date_stored
    if payload.responsible_user_id is not None:
        if db.get(User, payload.responsible_user_id) is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Responsible user not found")
        batch.responsible_user_id = payload.responsible_user_id
    if payload.notes is not None:
        batch.notes = payload.notes.strip() or None

    new = {
        "serial_from": batch.serial_from,
        "serial_to": batch.serial_to,
        "source_project": batch.source_project,
        "sample_type": batch.sample_type,
        "date_stored": batch.date_stored.isoformat(),
        "responsible_user_id": batch.responsible_user_id,
        "notes": batch.notes,
    }

    if prev != new:
        log_activity(
            db,
            action="SAMPLE_UPDATED",
            entity_type="sample_batch",
            entity_id=batch.id,
            entity_label=batch.batch_code,
            description=f"Updated sample batch {batch.batch_code}",
            previous_value=prev,
            new_value=new,
            performed_by_id=current_user.id,
        )
    db.commit()
    return serialize_sample_batch(_load_batch(db, batch.id), overlap_warnings=warnings)


@router.post("/{batch_id}/archive", response_model=SampleBatchOut)
def archive_sample(
    batch_id: int,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> SampleBatchOut:
    batch = _load_batch(db, batch_id)
    _ensure_can_manage_sample(current_user, batch)

    if batch.status == SampleBatchStatus.ARCHIVED:
        return serialize_sample_batch(batch)

    box = batch.box
    prev_box_status = box.status.value
    batch.status = SampleBatchStatus.ARCHIVED
    db.flush()
    recalculate_box_status(db, box)

    log_activity(
        db,
        action="SAMPLE_ARCHIVED",
        entity_type="sample_batch",
        entity_id=batch.id,
        entity_label=batch.batch_code,
        description=f"Archived sample batch {batch.batch_code} from box {box.location_code}",
        previous_value={"status": SampleBatchStatus.ACTIVE.value, "box_status": prev_box_status},
        new_value={"status": SampleBatchStatus.ARCHIVED.value, "box_status": box.status.value},
        performed_by_id=current_user.id,
    )
    if prev_box_status != box.status.value:
        log_activity(
            db,
            action="BOX_STATUS_CHANGED",
            entity_type="box",
            entity_id=box.id,
            entity_label=box.location_code,
            description=f"Box {box.location_code} recalculated to {box.status.value} after archiving last active batch",
            previous_value={"status": prev_box_status},
            new_value={"status": box.status.value},
            performed_by_id=current_user.id,
        )
    db.commit()
    return serialize_sample_batch(_load_batch(db, batch.id))


@router.post("/{batch_id}/transfer", response_model=SampleBatchOut)
def transfer_sample(
    batch_id: int,
    payload: SampleBatchTransferRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> SampleBatchOut:
    batch = _load_batch(db, batch_id)
    _ensure_can_manage_sample(current_user, batch)

    if batch.status != SampleBatchStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only active sample batches can be transferred",
        )
    if batch.box_id == payload.target_box_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Destination box must be different from current box",
        )

    source_box = batch.box
    target_box = (
        db.execute(select(Box).options(joinedload(Box.responsibilities)).where(Box.id == payload.target_box_id))
        .unique()
        .scalar_one_or_none()
    )
    if target_box is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination box not found")
    if target_box.status == BoxStatus.UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Destination box {target_box.location_code} is unavailable",
        )

    prev_source_status = source_box.status.value
    prev_target_status = target_box.status.value

    batch.box_id = target_box.id
    if payload.assign_responsible_to_box:
        resp_id = batch.responsible_user_id or current_user.id
        existing_ids = {r.user_id for r in target_box.responsibilities}
        if resp_id not in existing_ids:
            db.add(BoxResponsibility(box_id=target_box.id, user_id=resp_id, assigned_by_id=current_user.id))

    db.flush()
    recalculate_box_status(db, source_box)
    recalculate_box_status(db, target_box)

    log_activity(
        db,
        action="SAMPLE_MOVED",
        entity_type="sample_batch",
        entity_id=batch.id,
        entity_label=batch.batch_code,
        description=f"Transferred {batch.batch_code} from {source_box.location_code} to {target_box.location_code}"
        + (f" ({payload.note})" if payload.note else ""),
        previous_value={"box_id": source_box.id, "box_code": source_box.location_code},
        new_value={"box_id": target_box.id, "box_code": target_box.location_code},
        performed_by_id=current_user.id,
    )
    if prev_source_status != source_box.status.value:
        log_activity(
            db,
            action="BOX_STATUS_CHANGED",
            entity_type="box",
            entity_id=source_box.id,
            entity_label=source_box.location_code,
            description=f"Box {source_box.location_code} status changed from {prev_source_status} to {source_box.status.value}",
            previous_value={"status": prev_source_status},
            new_value={"status": source_box.status.value},
            performed_by_id=current_user.id,
        )
    if prev_target_status != target_box.status.value:
        log_activity(
            db,
            action="BOX_STATUS_CHANGED",
            entity_type="box",
            entity_id=target_box.id,
            entity_label=target_box.location_code,
            description=f"Box {target_box.location_code} status changed from {prev_target_status} to {target_box.status.value}",
            previous_value={"status": prev_target_status},
            new_value={"status": target_box.status.value},
            performed_by_id=current_user.id,
        )

    db.commit()
    return serialize_sample_batch(_load_batch(db, batch.id))
