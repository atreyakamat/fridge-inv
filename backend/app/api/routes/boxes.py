import math

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import get_active_batch_counts, serialize_activity, serialize_box_detail, serialize_box_summary
from app.core.deps import get_current_user, require_lab_or_admin
from app.db.session import get_db
from app.models.activity import ActivityLog
from app.models.sample import SampleBatch
from app.models.storage import Box, BoxResponsibility, BoxStatus, Fridge, Tray, Unit
from app.models.user import User, UserRole
from app.schemas.activity import ActivityLogOut
from app.schemas.storage import (
    BoxAssignUsersRequest,
    BoxDetailOut,
    BoxMoveContentsRequest,
    BoxReserveRequest,
    BoxStatusChangeRequest,
    BoxUpdateRequest,
)
from app.services.activity import log_activity
from app.services.storage import count_active_batches_in_box, move_box_contents

router = APIRouter(prefix="/boxes", tags=["Boxes"])


def _load_box_detail(db: Session, box_id: int) -> Box:
    box = (
        db.execute(
            select(Box)
            .options(
                joinedload(Box.fridge).joinedload(Fridge.created_by),
                joinedload(Box.unit),
                joinedload(Box.tray),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.assigned_by),
                joinedload(Box.sample_batches).joinedload(SampleBatch.added_by),
                joinedload(Box.sample_batches).joinedload(SampleBatch.responsible_user),
            )
            .where(Box.id == box_id)
        )
        .unique()
        .scalar_one_or_none()
    )
    if box is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Box not found")
    return box


def _ensure_can_edit_box(current_user: User, box: Box, *, allow_unassigned_empty: bool = False) -> None:
    if current_user.role == UserRole.ADMIN:
        return
    if current_user.role not in (UserRole.LAB_USER, UserRole.MEMBER):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Read-only access")
    assigned_ids = {r.user_id for r in box.responsibilities}
    if current_user.id in assigned_ids:
        return
    if allow_unassigned_empty and box.status == BoxStatus.EMPTY and not assigned_ids:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only administrators or assigned responsible users can modify this box",
    )


@router.get("")
def list_boxes(
    search: str | None = Query(default=None),
    fridge_id: int | None = Query(default=None),
    unit_code: str | None = Query(default=None),
    tray_code: str | None = Query(default=None),
    box_status: BoxStatus | None = Query(default=None, alias="status"),
    responsible_user_id: int | None = Query(default=None),
    sort_by: str = Query(default="location_code"),
    sort_dir: str = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    stmt = (
        select(Box)
        .join(Unit, Box.unit_id == Unit.id)
        .join(Tray, Box.tray_id == Tray.id)
    )
    count_stmt = (
        select(func.count(func.distinct(Box.id)))
        .join(Unit, Box.unit_id == Unit.id)
        .join(Tray, Box.tray_id == Tray.id)
    )

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Box.location_code.ilike(pattern))
        count_stmt = count_stmt.where(Box.location_code.ilike(pattern))
    if fridge_id is not None:
        stmt = stmt.where(Box.fridge_id == fridge_id)
        count_stmt = count_stmt.where(Box.fridge_id == fridge_id)
    if unit_code and unit_code.strip():
        stmt = stmt.where(Unit.code == unit_code.strip().upper())
        count_stmt = count_stmt.where(Unit.code == unit_code.strip().upper())
    if tray_code and tray_code.strip():
        stmt = stmt.where(Tray.code == tray_code.strip().upper())
        count_stmt = count_stmt.where(Tray.code == tray_code.strip().upper())
    if box_status is not None:
        stmt = stmt.where(Box.status == box_status)
        count_stmt = count_stmt.where(Box.status == box_status)
    if responsible_user_id is not None:
        stmt = stmt.join(BoxResponsibility, Box.id == BoxResponsibility.box_id).where(
            BoxResponsibility.user_id == responsible_user_id
        )
        count_stmt = count_stmt.join(BoxResponsibility, Box.id == BoxResponsibility.box_id).where(
            BoxResponsibility.user_id == responsible_user_id
        )

    total = int(db.execute(count_stmt).scalar_one())

    sort_map = {
        "location_code": Box.location_code,
        "status": Box.status,
        "updated_at": Box.updated_at,
    }
    sort_col = sort_map.get(sort_by, Box.location_code)
    order_fn = desc if sort_dir.lower() == "desc" else asc

    stmt = (
        stmt.options(
            joinedload(Box.fridge),
            joinedload(Box.unit),
            joinedload(Box.tray),
            joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
        )
        .distinct()
        .order_by(order_fn(sort_col), Box.location_code)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    boxes = db.execute(stmt).unique().scalars().all()
    batch_counts = get_active_batch_counts(db, [b.id for b in boxes])

    return {
        "items": [serialize_box_summary(b, batch_counts.get(b.id, 0)).model_dump() for b in boxes],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, math.ceil(total / page_size)),
    }


@router.get("/by-code/{location_code}", response_model=BoxDetailOut)
def get_box_by_code(
    location_code: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = db.execute(select(Box.id).where(Box.location_code == location_code.strip().upper())).scalar_one_or_none()
    if box is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Box not found")
    return serialize_box_detail(_load_box_detail(db, box))


@router.get("/{box_id}", response_model=BoxDetailOut)
def get_box(
    box_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.get("/{box_id}/activity", response_model=list[ActivityLogOut])
def get_box_activity(
    box_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ActivityLogOut]:
    box = db.get(Box, box_id)
    if box is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Box not found")

    entries = (
        db.execute(
            select(ActivityLog)
            .options(joinedload(ActivityLog.performed_by))
            .where(
                ((ActivityLog.entity_type == "box") & (ActivityLog.entity_id == str(box_id)))
                | (ActivityLog.entity_label == box.location_code)
                | (ActivityLog.description.ilike(f"%{box.location_code}%"))
            )
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(100)
        )
        .scalars()
        .all()
    )
    return [serialize_activity(e) for e in entries]


@router.patch("/{box_id}", response_model=BoxDetailOut)
def update_box(
    box_id: int,
    payload: BoxUpdateRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = _load_box_detail(db, box_id)
    _ensure_can_edit_box(current_user, box)

    prev = {"notes": box.notes}
    box.notes = payload.notes.strip() if payload.notes else None
    new = {"notes": box.notes}

    if prev != new:
        log_activity(
            db,
            action="BOX_UPDATED",
            entity_type="box",
            entity_id=box.id,
            entity_label=box.location_code,
            description=f"Updated notes on box {box.location_code}",
            previous_value=prev,
            new_value=new,
            performed_by_id=current_user.id,
        )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.put("/{box_id}/responsible-users", response_model=BoxDetailOut)
def set_responsible_users(
    box_id: int,
    payload: BoxAssignUsersRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = _load_box_detail(db, box_id)
    _ensure_can_edit_box(current_user, box, allow_unassigned_empty=True)

    unique_ids = list(dict.fromkeys(payload.user_ids))
    users: list[User] = []
    if unique_ids:
        users = db.execute(select(User).where(User.id.in_(unique_ids))).scalars().all()
        if len(users) != len(unique_ids):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="One or more users do not exist")

    prev_names = sorted(r.user.full_name for r in box.responsibilities if r.user is not None)
    new_names = sorted(u.full_name for u in users)

    for resp in list(box.responsibilities):
        if resp.user_id not in unique_ids:
            db.delete(resp)
    existing_ids = {r.user_id for r in box.responsibilities}
    for uid in unique_ids:
        if uid not in existing_ids:
            db.add(BoxResponsibility(box_id=box.id, user_id=uid, assigned_by_id=current_user.id))

    if prev_names != new_names:
        log_activity(
            db,
            action="RESPONSIBLE_USER_CHANGED",
            entity_type="box",
            entity_id=box.id,
            entity_label=box.location_code,
            description=f"Updated responsible user(s) for {box.location_code}",
            previous_value={"responsible_users": prev_names},
            new_value={"responsible_users": new_names},
            performed_by_id=current_user.id,
        )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.post("/{box_id}/reserve", response_model=BoxDetailOut)
def reserve_box(
    box_id: int,
    payload: BoxReserveRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = _load_box_detail(db, box_id)
    _ensure_can_edit_box(current_user, box, allow_unassigned_empty=True)

    active_count = count_active_batches_in_box(db, box.id)
    if active_count > 0 or box.status == BoxStatus.OCCUPIED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot reserve an occupied box. Move or archive its active sample batches first.",
        )
    if box.status == BoxStatus.UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot reserve an unavailable box. Restore it to service first.",
        )

    prev_status = box.status.value
    box.status = BoxStatus.RESERVED
    if payload.notes is not None:
        box.notes = payload.notes.strip() or box.notes

    user_ids = list(dict.fromkeys(payload.user_ids)) if payload.user_ids else [current_user.id]
    users = db.execute(select(User).where(User.id.in_(user_ids))).scalars().all()
    if len(users) != len(user_ids):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="One or more users do not exist")

    existing_ids = {r.user_id for r in box.responsibilities}
    for uid in user_ids:
        if uid not in existing_ids:
            db.add(BoxResponsibility(box_id=box.id, user_id=uid, assigned_by_id=current_user.id))

    log_activity(
        db,
        action="BOX_RESERVED",
        entity_type="box",
        entity_id=box.id,
        entity_label=box.location_code,
        description=f"Reserved box {box.location_code} for {', '.join(u.full_name for u in users)}",
        previous_value={"status": prev_status},
        new_value={"status": box.status.value, "responsible_users": [u.full_name for u in users]},
        performed_by_id=current_user.id,
    )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.post("/{box_id}/release", response_model=BoxDetailOut)
def release_box(
    box_id: int,
    payload: BoxStatusChangeRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = _load_box_detail(db, box_id)
    _ensure_can_edit_box(current_user, box)

    active_count = count_active_batches_in_box(db, box.id)
    if active_count > 0 or box.status == BoxStatus.OCCUPIED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot mark an occupied box empty without handling its active sample batches first.",
        )
    if box.status != BoxStatus.RESERVED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only reserved boxes can be released.",
        )

    prev_status = box.status.value
    prev_users = [r.user.full_name for r in box.responsibilities if r.user is not None]
    for resp in list(box.responsibilities):
        db.delete(resp)
    box.status = BoxStatus.EMPTY
    if payload.notes is not None:
        box.notes = payload.notes.strip() or None

    log_activity(
        db,
        action="BOX_RELEASED",
        entity_type="box",
        entity_id=box.id,
        entity_label=box.location_code,
        description=f"Released reservation on box {box.location_code}",
        previous_value={"status": prev_status, "responsible_users": prev_users},
        new_value={"status": box.status.value, "responsible_users": []},
        performed_by_id=current_user.id,
    )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.post("/{box_id}/unavailable", response_model=BoxDetailOut)
def mark_box_unavailable(
    box_id: int,
    payload: BoxStatusChangeRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = _load_box_detail(db, box_id)
    _ensure_can_edit_box(current_user, box, allow_unassigned_empty=True)

    active_count = count_active_batches_in_box(db, box.id)
    if active_count > 0 or box.status == BoxStatus.OCCUPIED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot mark an occupied box unavailable. Move or archive its active sample batches first.",
        )

    prev_status = box.status.value
    box.status = BoxStatus.UNAVAILABLE
    if payload.notes is not None:
        box.notes = payload.notes.strip() or box.notes

    log_activity(
        db,
        action="BOX_STATUS_CHANGED",
        entity_type="box",
        entity_id=box.id,
        entity_label=box.location_code,
        description=f"Marked box {box.location_code} unavailable" + (f": {payload.notes}" if payload.notes else ""),
        previous_value={"status": prev_status},
        new_value={"status": box.status.value, "notes": box.notes},
        performed_by_id=current_user.id,
    )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.post("/{box_id}/restore", response_model=BoxDetailOut)
def restore_box(
    box_id: int,
    payload: BoxStatusChangeRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    box = _load_box_detail(db, box_id)
    if current_user.role not in (UserRole.ADMIN, UserRole.LAB_USER, UserRole.MEMBER):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Read-only access")
    if box.status != BoxStatus.UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only unavailable boxes can be restored to service.",
        )

    prev_status = box.status.value
    box.status = BoxStatus.EMPTY
    if payload.notes is not None:
        box.notes = payload.notes.strip() or None

    log_activity(
        db,
        action="BOX_STATUS_CHANGED",
        entity_type="box",
        entity_id=box.id,
        entity_label=box.location_code,
        description=f"Restored box {box.location_code} to service (EMPTY)",
        previous_value={"status": prev_status},
        new_value={"status": box.status.value},
        performed_by_id=current_user.id,
    )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, box_id))


@router.post("/{box_id}/move-contents", response_model=BoxDetailOut)
def move_contents(
    box_id: int,
    payload: BoxMoveContentsRequest,
    current_user: User = Depends(require_lab_or_admin),
    db: Session = Depends(get_db),
) -> BoxDetailOut:
    source_box = _load_box_detail(db, box_id)
    _ensure_can_edit_box(current_user, source_box)
    target_box = _load_box_detail(db, payload.target_box_id)

    move_box_contents(
        db,
        source_box=source_box,
        target_box=target_box,
        actor_id=current_user.id,
        copy_responsibilities=payload.copy_responsibilities,
        release_source_responsibilities=payload.release_source_responsibilities,
        note=payload.note,
    )
    db.commit()
    return serialize_box_detail(_load_box_detail(db, target_box.id))
