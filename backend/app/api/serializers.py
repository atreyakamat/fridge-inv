from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.activity import ActivityLog
from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.storage import Box, BoxStatus, Fridge, Tray, Unit
from app.models.user import User
from app.schemas.activity import ActivityLogOut
from app.schemas.fridge import FridgeOut, FridgeStats
from app.schemas.sample import OverlapWarning, SampleBatchOut
from app.schemas.storage import BoxDetailOut, BoxResponsibilityOut, BoxSummaryOut, SampleBatchInBoxOut
from app.schemas.user import UserBrief


def user_brief(user: User | None) -> UserBrief | None:
    if user is None:
        return None
    return UserBrief(
        id=user.id,
        full_name=user.full_name,
        username=user.username,
        role=user.role,
        is_active=user.is_active,
    )


def compute_fridge_stats(db: Session, fridge_id: int) -> FridgeStats:
    total_units = int(db.execute(select(func.count(Unit.id)).where(Unit.fridge_id == fridge_id)).scalar_one())
    total_trays = int(
        db.execute(
            select(func.count(Tray.id)).join(Unit, Tray.unit_id == Unit.id).where(Unit.fridge_id == fridge_id)
        ).scalar_one()
    )

    status_rows = db.execute(
        select(Box.status, func.count(Box.id)).where(Box.fridge_id == fridge_id).group_by(Box.status)
    ).all()
    counts = {row[0]: int(row[1]) for row in status_rows}
    occupied = counts.get(BoxStatus.OCCUPIED, 0)
    empty = counts.get(BoxStatus.EMPTY, 0)
    reserved = counts.get(BoxStatus.RESERVED, 0)
    unavailable = counts.get(BoxStatus.UNAVAILABLE, 0)
    total_boxes = occupied + empty + reserved + unavailable

    active_batches = int(
        db.execute(
            select(func.count(SampleBatch.id))
            .join(Box, SampleBatch.box_id == Box.id)
            .where(Box.fridge_id == fridge_id, SampleBatch.status == SampleBatchStatus.ACTIVE)
        ).scalar_one()
    )
    occupancy_pct = round((occupied / total_boxes) * 100, 1) if total_boxes > 0 else 0.0

    return FridgeStats(
        total_units=total_units,
        total_trays=total_trays,
        total_boxes=total_boxes,
        occupied_boxes=occupied,
        empty_boxes=empty,
        reserved_boxes=reserved,
        unavailable_boxes=unavailable,
        active_batches=active_batches,
        occupancy_percentage=occupancy_pct,
    )


def serialize_fridge(db: Session, fridge: Fridge) -> FridgeOut:
    return FridgeOut(
        id=fridge.id,
        code=fridge.code,
        name=fridge.name,
        location=fridge.location,
        department=fridge.department,
        temperature_info=fridge.temperature_info,
        description=fridge.description,
        notes=fridge.notes,
        status=fridge.status,
        is_demo=fridge.is_demo,
        created_by=user_brief(fridge.created_by),
        created_at=fridge.created_at,
        updated_at=fridge.updated_at,
        stats=compute_fridge_stats(db, fridge.id),
    )


def get_active_batch_counts(db: Session, box_ids: list[int]) -> dict[int, int]:
    if not box_ids:
        return {}
    rows = db.execute(
        select(SampleBatch.box_id, func.count(SampleBatch.id))
        .where(SampleBatch.box_id.in_(box_ids), SampleBatch.status == SampleBatchStatus.ACTIVE)
        .group_by(SampleBatch.box_id)
    ).all()
    return {int(row[0]): int(row[1]) for row in rows}


def serialize_box_summary(box: Box, active_batch_count: int = 0) -> BoxSummaryOut:
    resp_users = [user_brief(r.user) for r in box.responsibilities if r.user is not None]
    resp_users_sorted = sorted(resp_users, key=lambda u: u.full_name.lower())  # type: ignore[union-attr]
    return BoxSummaryOut(
        id=box.id,
        code=box.code,
        location_code=box.location_code,
        box_number=box.box_number,
        status=box.status,
        fridge_id=box.fridge_id,
        fridge_code=box.fridge.code,
        fridge_name=box.fridge.name,
        unit_id=box.unit_id,
        unit_code=box.unit.code,
        tray_id=box.tray_id,
        tray_code=box.tray.code,
        notes=box.notes,
        active_batch_count=active_batch_count,
        responsible_users=resp_users_sorted,  # type: ignore[arg-type]
        updated_at=box.updated_at,
    )


def serialize_box_detail(box: Box) -> BoxDetailOut:
    batches_sorted = sorted(
        box.sample_batches,
        key=lambda b: (0 if b.status == SampleBatchStatus.ACTIVE else 1, -b.id),
    )
    active_count = sum(1 for b in batches_sorted if b.status == SampleBatchStatus.ACTIVE)
    summary = serialize_box_summary(box, active_batch_count=active_count)

    batch_outs = [
        SampleBatchInBoxOut(
            id=b.id,
            batch_code=b.batch_code,
            serial_from=b.serial_from,
            serial_to=b.serial_to,
            source_project=b.source_project,
            sample_type=b.sample_type,
            date_stored=b.date_stored,
            status=b.status,
            notes=b.notes,
            added_by=user_brief(b.added_by),
            responsible_user=user_brief(b.responsible_user),
            is_demo=b.is_demo,
            created_at=b.created_at,
            updated_at=b.updated_at,
        )
        for b in batches_sorted
    ]
    resps = [
        BoxResponsibilityOut(
            id=r.id,
            user=user_brief(r.user),  # type: ignore[arg-type]
            assigned_by=user_brief(r.assigned_by),
            assigned_at=r.assigned_at,
        )
        for r in box.responsibilities
        if r.user is not None
    ]
    return BoxDetailOut(
        **summary.model_dump(),
        created_at=box.created_at,
        created_by=user_brief(box.fridge.created_by) if box.fridge else None,
        sample_batches=batch_outs,
        responsibilities=resps,
        is_demo=box.is_demo,
    )


def serialize_sample_batch(
    batch: SampleBatch,
    overlap_warnings: list[OverlapWarning] | None = None,
) -> SampleBatchOut:
    box = batch.box
    box_resp_users = [user_brief(r.user) for r in box.responsibilities if r.user is not None]
    return SampleBatchOut(
        id=batch.id,
        batch_code=batch.batch_code,
        box_id=box.id,
        box_location_code=box.location_code,
        fridge_id=box.fridge_id,
        fridge_code=box.fridge.code,
        fridge_name=box.fridge.name,
        unit_code=box.unit.code,
        tray_code=box.tray.code,
        box_code=box.code,
        box_responsible_users=box_resp_users,  # type: ignore[arg-type]
        serial_from=batch.serial_from,
        serial_to=batch.serial_to,
        source_project=batch.source_project,
        sample_type=batch.sample_type,
        date_stored=batch.date_stored,
        added_by=user_brief(batch.added_by),
        responsible_user=user_brief(batch.responsible_user),
        notes=batch.notes,
        status=batch.status,
        is_demo=batch.is_demo,
        created_at=batch.created_at,
        updated_at=batch.updated_at,
        overlap_warnings=overlap_warnings or [],
    )


def serialize_activity(entry: ActivityLog) -> ActivityLogOut:
    return ActivityLogOut(
        id=entry.id,
        action=entry.action,
        entity_type=entry.entity_type,
        entity_id=entry.entity_id,
        entity_label=entry.entity_label,
        description=entry.description,
        previous_value=entry.previous_value,
        new_value=entry.new_value,
        performed_by=user_brief(entry.performed_by),
        created_at=entry.created_at,
    )
