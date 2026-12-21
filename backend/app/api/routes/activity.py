import math
from datetime import datetime, time, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import serialize_activity
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.activity import ActivityLog
from app.models.user import User
from app.schemas.activity import PaginatedActivityOut

router = APIRouter(prefix="/activity", tags=["Activity History"])


@router.get("", response_model=PaginatedActivityOut)
def list_activity(
    action: str | None = Query(default=None),
    entity_type: str | None = Query(default=None),
    user_id: int | None = Query(default=None),
    mine: bool = Query(default=False),
    search: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedActivityOut:
    """Append-only activity log. No update or delete endpoints are exposed."""
    stmt = select(ActivityLog).options(joinedload(ActivityLog.performed_by))
    count_stmt = select(func.count(ActivityLog.id))

    if mine:
        user_id = current_user.id

    if action and action.strip():
        stmt = stmt.where(ActivityLog.action == action.strip())
        count_stmt = count_stmt.where(ActivityLog.action == action.strip())
    if entity_type and entity_type.strip():
        stmt = stmt.where(ActivityLog.entity_type == entity_type.strip())
        count_stmt = count_stmt.where(ActivityLog.entity_type == entity_type.strip())
    if user_id is not None:
        stmt = stmt.where(ActivityLog.performed_by_id == user_id)
        count_stmt = count_stmt.where(ActivityLog.performed_by_id == user_id)
    if search and search.strip():
        pat = f"%{search.strip()}%"
        cond = ActivityLog.entity_label.ilike(pat) | ActivityLog.description.ilike(pat) | ActivityLog.action.ilike(pat)
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if date_from:
        try:
            d_from = datetime.combine(datetime.fromisoformat(date_from).date(), time.min, tzinfo=timezone.utc)
            stmt = stmt.where(ActivityLog.created_at >= d_from)
            count_stmt = count_stmt.where(ActivityLog.created_at >= d_from)
        except ValueError:
            pass
    if date_to:
        try:
            d_to = datetime.combine(datetime.fromisoformat(date_to).date(), time.max, tzinfo=timezone.utc)
            stmt = stmt.where(ActivityLog.created_at <= d_to)
            count_stmt = count_stmt.where(ActivityLog.created_at <= d_to)
        except ValueError:
            pass

    total = int(db.execute(count_stmt).scalar_one())
    entries = (
        db.execute(
            stmt.order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )

    return PaginatedActivityOut(
        items=[serialize_activity(e) for e in entries],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/actions", response_model=list[str])
def list_activity_actions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[str]:
    rows = db.execute(select(ActivityLog.action).distinct().order_by(ActivityLog.action)).scalars().all()
    return list(rows)
