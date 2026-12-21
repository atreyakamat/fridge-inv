from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import (
    get_active_batch_counts,
    serialize_activity,
    serialize_box_summary,
    serialize_fridge,
    serialize_sample_batch,
)
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.activity import ActivityLog
from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.setting import AppSetting
from app.models.storage import Box, BoxResponsibility, BoxStatus, Fridge, FridgeStatus, Tray, Unit
from app.models.user import User, UserRole
from app.schemas.dashboard import DashboardSummaryOut

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardSummaryOut:
    fridges = (
        db.execute(
            select(Fridge)
            .options(joinedload(Fridge.created_by))
            .where(Fridge.status != FridgeStatus.ARCHIVED)
            .order_by(Fridge.code)
        )
        .scalars()
        .all()
    )
    all_fridge_statuses = db.execute(select(Fridge.status, func.count(Fridge.id)).group_by(Fridge.status)).all()
    fridge_counts = {r[0]: int(r[1]) for r in all_fridge_statuses}

    active_fridges = fridge_counts.get(FridgeStatus.ACTIVE, 0)
    inactive_fridges = fridge_counts.get(FridgeStatus.INACTIVE, 0)
    archived_fridges = fridge_counts.get(FridgeStatus.ARCHIVED, 0)
    total_fridges = active_fridges + inactive_fridges + archived_fridges

    non_archived_ids = [f.id for f in fridges]
    if non_archived_ids:
        total_units = int(
            db.execute(select(func.count(Unit.id)).where(Unit.fridge_id.in_(non_archived_ids))).scalar_one()
        )
        total_trays = int(
            db.execute(
                select(func.count(Tray.id))
                .join(Unit, Tray.unit_id == Unit.id)
                .where(Unit.fridge_id.in_(non_archived_ids))
            ).scalar_one()
        )
        box_status_rows = db.execute(
            select(Box.status, func.count(Box.id))
            .where(Box.fridge_id.in_(non_archived_ids))
            .group_by(Box.status)
        ).all()
        box_counts = {r[0]: int(r[1]) for r in box_status_rows}
        active_batches = int(
            db.execute(
                select(func.count(SampleBatch.id))
                .join(Box, SampleBatch.box_id == Box.id)
                .where(
                    Box.fridge_id.in_(non_archived_ids),
                    SampleBatch.status == SampleBatchStatus.ACTIVE,
                )
            ).scalar_one()
        )
    else:
        total_units = 0
        total_trays = 0
        box_counts = {}
        active_batches = 0

    occupied = box_counts.get(BoxStatus.OCCUPIED, 0)
    empty = box_counts.get(BoxStatus.EMPTY, 0)
    reserved = box_counts.get(BoxStatus.RESERVED, 0)
    unavailable = box_counts.get(BoxStatus.UNAVAILABLE, 0)
    total_boxes = occupied + empty + reserved + unavailable
    occupancy_pct = round((occupied / total_boxes) * 100, 1) if total_boxes > 0 else 0.0

    recent_entries = (
        db.execute(
            select(ActivityLog)
            .options(joinedload(ActivityLog.performed_by))
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(8)
        )
        .scalars()
        .all()
    )

    lab_setting = db.get(AppSetting, "lab_name")
    lab_name = lab_setting.value if lab_setting else "LabVault"

    user_rows = db.execute(select(User.role, User.is_active)).all()
    by_role = {r.value: 0 for r in UserRole}
    active_users = 0
    for u_role, u_active in user_rows:
        by_role[u_role.value] = by_role.get(u_role.value, 0) + 1
        if u_active:
            active_users += 1

    recent_sample_rows = (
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
            .order_by(SampleBatch.created_at.desc(), SampleBatch.id.desc())
            .limit(6)
        )
        .unique()
        .scalars()
        .all()
    )

    has_demo_data = (
        db.execute(select(Fridge.id).where(Fridge.is_demo.is_(True)).limit(1)).first() is not None
        or db.execute(select(SampleBatch.id).where(SampleBatch.is_demo.is_(True)).limit(1)).first() is not None
    )

    return DashboardSummaryOut(
        lab_name=lab_name,
        total_fridges=total_fridges,
        active_fridges=active_fridges,
        inactive_fridges=inactive_fridges,
        archived_fridges=archived_fridges,
        total_units=total_units,
        total_trays=total_trays,
        total_boxes=total_boxes,
        occupied_boxes=occupied,
        empty_boxes=empty,
        reserved_boxes=reserved,
        unavailable_boxes=unavailable,
        active_sample_batches=active_batches,
        occupancy_percentage=occupancy_pct,
        fridges=[serialize_fridge(db, f) for f in fridges],
        recent_activity=[serialize_activity(e) for e in recent_entries],
        recent_samples=[serialize_sample_batch(b) for b in recent_sample_rows],
        user_summary={"total": len(user_rows), "active": active_users, "by_role": by_role},
        has_demo_data=has_demo_data,
    )


@router.get("/member")
def get_member_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Personal workspace summary for Members (and read-only Viewers)."""
    assigned_boxes = (
        db.execute(
            select(Box)
            .join(BoxResponsibility, Box.id == BoxResponsibility.box_id)
            .options(
                joinedload(Box.fridge),
                joinedload(Box.unit),
                joinedload(Box.tray),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
            )
            .where(BoxResponsibility.user_id == current_user.id)
            .order_by(Box.location_code)
        )
        .unique()
        .scalars()
        .all()
    )
    batch_counts = get_active_batch_counts(db, [b.id for b in assigned_boxes])

    my_batches_all = (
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
            .where(
                or_(
                    SampleBatch.added_by_id == current_user.id,
                    SampleBatch.responsible_user_id == current_user.id,
                )
            )
            .order_by(SampleBatch.date_stored.desc(), SampleBatch.id.desc())
        )
        .unique()
        .scalars()
        .all()
    )

    registered_by_me_count = sum(1 for b in my_batches_all if b.added_by_id == current_user.id)
    currently_stored_count = sum(1 for b in my_batches_all if b.status == SampleBatchStatus.ACTIVE)

    my_box_codes = [b.location_code for b in assigned_boxes]
    act_cond = [ActivityLog.performed_by_id == current_user.id]
    if my_box_codes:
        act_cond.append(ActivityLog.entity_label.in_(my_box_codes))

    recent_activity = (
        db.execute(
            select(ActivityLog)
            .options(joinedload(ActivityLog.performed_by))
            .where(or_(*act_cond))
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(10)
        )
        .scalars()
        .all()
    )

    reserved_mine = sum(1 for b in assigned_boxes if b.status == BoxStatus.RESERVED)

    return {
        "assigned_boxes_count": len(assigned_boxes),
        "batches_registered_by_me": registered_by_me_count,
        "active_samples_stored": currently_stored_count,
        "reserved_boxes_count": reserved_mine,
        "recent_activity_count": len(recent_activity),
        "assigned_boxes": [serialize_box_summary(b, batch_counts.get(b.id, 0)).model_dump() for b in assigned_boxes],
        "recent_samples": [serialize_sample_batch(b).model_dump() for b in my_batches_all[:8]],
        "recent_activity": [serialize_activity(a).model_dump() for a in recent_activity],
    }


@router.get("/personnel")
def get_personnel_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Operations-focused dashboard for Lab Personnel."""
    lab_setting = db.get(AppSetting, "lab_name")
    lab_name = lab_setting.value if lab_setting else "Laboratory Storage"

    fridges = (
        db.execute(
            select(Fridge)
            .options(joinedload(Fridge.created_by))
            .where(Fridge.status != FridgeStatus.ARCHIVED)
            .order_by(Fridge.code)
        )
        .scalars()
        .all()
    )
    non_archived_ids = [f.id for f in fridges]
    box_counts: dict[BoxStatus, int] = {}
    if non_archived_ids:
        rows = db.execute(
            select(Box.status, func.count(Box.id))
            .where(Box.fridge_id.in_(non_archived_ids))
            .group_by(Box.status)
        ).all()
        box_counts = {r[0]: int(r[1]) for r in rows}

    assigned_count = int(
        db.execute(
            select(func.count(BoxResponsibility.id)).where(BoxResponsibility.user_id == current_user.id)
        ).scalar_one()
    )
    registered_count = int(
        db.execute(select(func.count(SampleBatch.id)).where(SampleBatch.added_by_id == current_user.id)).scalar_one()
    )

    # Recently handled boxes derived from user's own samples and assigned boxes (real DB records)
    recent_batch_box_ids = (
        db.execute(
            select(SampleBatch.box_id)
            .where(
                or_(
                    SampleBatch.added_by_id == current_user.id,
                    SampleBatch.responsible_user_id == current_user.id,
                )
            )
            .order_by(SampleBatch.updated_at.desc(), SampleBatch.id.desc())
            .limit(20)
        )
        .scalars()
        .all()
    )
    assigned_box_ids = (
        db.execute(
            select(BoxResponsibility.box_id)
            .where(BoxResponsibility.user_id == current_user.id)
            .order_by(BoxResponsibility.assigned_at.desc())
            .limit(20)
        )
        .scalars()
        .all()
    )
    ordered_box_ids = list(dict.fromkeys([*recent_batch_box_ids, *assigned_box_ids]))[:8]

    recent_boxes: list[Box] = []
    if ordered_box_ids:
        loaded = (
            db.execute(
                select(Box)
                .options(
                    joinedload(Box.fridge),
                    joinedload(Box.unit),
                    joinedload(Box.tray),
                    joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
                )
                .where(Box.id.in_(ordered_box_ids))
            )
            .unique()
            .scalars()
            .all()
        )
        by_id = {b.id: b for b in loaded}
        recent_boxes = [by_id[bid] for bid in ordered_box_ids if bid in by_id]

    batch_counts = get_active_batch_counts(db, [b.id for b in recent_boxes])

    recent_activity = (
        db.execute(
            select(ActivityLog)
            .options(joinedload(ActivityLog.performed_by))
            .where(ActivityLog.entity_type.in_(["sample_batch", "box"]))
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(10)
        )
        .scalars()
        .all()
    )

    return {
        "lab_name": lab_name,
        "assigned_boxes_count": assigned_count,
        "occupied_boxes_count": box_counts.get(BoxStatus.OCCUPIED, 0),
        "available_boxes_count": box_counts.get(BoxStatus.EMPTY, 0),
        "batches_registered_by_me": registered_count,
        "recently_handled_count": len(recent_boxes),
        "fridges": [serialize_fridge(db, f).model_dump() for f in fridges],
        "recently_used_boxes": [serialize_box_summary(b, batch_counts.get(b.id, 0)).model_dump() for b in recent_boxes],
        "recent_activity": [serialize_activity(a).model_dump() for a in recent_activity],
    }


@router.get("/notifications")
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Return latest role-scoped audit events for the header notification popover."""
    stmt = (
        select(ActivityLog)
        .options(joinedload(ActivityLog.performed_by))
        .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
        .limit(8)
    )
    if current_user.role == UserRole.MEMBER:
        my_box_codes = list(
            db.execute(
                select(Box.location_code)
                .join(BoxResponsibility, Box.id == BoxResponsibility.box_id)
                .where(BoxResponsibility.user_id == current_user.id)
            )
            .scalars()
            .all()
        )
        cond = [ActivityLog.performed_by_id == current_user.id]
        if my_box_codes:
            cond.append(ActivityLog.entity_label.in_(my_box_codes))
        stmt = stmt.where(or_(*cond))
    elif current_user.role == UserRole.LAB_USER:
        stmt = stmt.where(ActivityLog.entity_type.in_(["sample_batch", "box", "fridge"]))

    entries = db.execute(stmt).scalars().all()
    return [serialize_activity(e).model_dump() for e in entries]
