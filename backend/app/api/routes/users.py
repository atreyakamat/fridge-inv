from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import serialize_activity
from app.core.deps import get_current_user, require_admin
from app.core.security import hash_password
from app.db.session import get_db
from app.models.activity import ActivityLog
from app.models.sample import SampleBatch
from app.models.storage import BoxResponsibility
from app.models.user import User, UserRole
from app.schemas.activity import ActivityLogOut
from app.schemas.user import UserBrief, UserCreate, UserDetailOut, UserOut, UserUpdate
from app.services.activity import log_activity

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/brief", response_model=list[UserBrief])
def list_users_brief(
    active_only: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UserBrief]:
    """Compact user list for filter dropdowns and responsibility assignment selectors."""
    stmt = select(User).order_by(User.full_name)
    if active_only:
        stmt = stmt.where(User.is_active.is_(True))
    users = db.execute(stmt).scalars().all()
    return [UserBrief.model_validate(u) for u in users]


@router.get("/me/profile", response_model=UserDetailOut)
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserDetailOut:
    """Return the authenticated user's own profile details and storage statistics."""
    assigned = int(
        db.execute(
            select(func.count(BoxResponsibility.id)).where(BoxResponsibility.user_id == current_user.id)
        ).scalar_one()
    )
    added = int(
        db.execute(select(func.count(SampleBatch.id)).where(SampleBatch.added_by_id == current_user.id)).scalar_one()
    )
    resp = int(
        db.execute(
            select(func.count(SampleBatch.id)).where(SampleBatch.responsible_user_id == current_user.id)
        ).scalar_one()
    )
    last_act = db.execute(
        select(func.max(ActivityLog.created_at)).where(ActivityLog.performed_by_id == current_user.id)
    ).scalar_one_or_none()
    return UserDetailOut(
        **UserOut.model_validate(current_user).model_dump(),
        assigned_boxes_count=assigned,
        added_batches_count=added,
        responsible_batches_count=resp,
        last_activity_at=last_act,
    )


@router.get("/me/activity", response_model=list[ActivityLogOut])
def get_my_activity(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ActivityLogOut]:
    entries = (
        db.execute(
            select(ActivityLog)
            .options(joinedload(ActivityLog.performed_by))
            .where(ActivityLog.performed_by_id == current_user.id)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(100)
        )
        .scalars()
        .all()
    )
    return [serialize_activity(e) for e in entries]


@router.get("", response_model=list[UserDetailOut])
def list_users(
    search: str | None = Query(default=None),
    role: UserRole | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[UserDetailOut]:
    stmt = select(User).order_by(User.full_name)
    if role is not None:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    if search and search.strip():
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            User.full_name.ilike(pat) | User.username.ilike(pat) | User.email.ilike(pat)
        )
    users = db.execute(stmt).scalars().all()

    box_counts = dict(
        db.execute(
            select(BoxResponsibility.user_id, func.count(BoxResponsibility.id)).group_by(BoxResponsibility.user_id)
        ).all()
    )
    added_counts = dict(
        db.execute(
            select(SampleBatch.added_by_id, func.count(SampleBatch.id))
            .where(SampleBatch.added_by_id.is_not(None))
            .group_by(SampleBatch.added_by_id)
        ).all()
    )
    resp_counts = dict(
        db.execute(
            select(SampleBatch.responsible_user_id, func.count(SampleBatch.id))
            .where(SampleBatch.responsible_user_id.is_not(None))
            .group_by(SampleBatch.responsible_user_id)
        ).all()
    )
    last_acts = dict(
        db.execute(
            select(ActivityLog.performed_by_id, func.max(ActivityLog.created_at))
            .where(ActivityLog.performed_by_id.is_not(None))
            .group_by(ActivityLog.performed_by_id)
        ).all()
    )

    return [
        UserDetailOut(
            **UserOut.model_validate(u).model_dump(),
            assigned_boxes_count=int(box_counts.get(u.id, 0)),
            added_batches_count=int(added_counts.get(u.id, 0)),
            responsible_batches_count=int(resp_counts.get(u.id, 0)),
            last_activity_at=last_acts.get(u.id),
        )
        for u in users
    ]


@router.get("/{user_id}", response_model=UserDetailOut)
def get_user(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UserDetailOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    assigned = int(
        db.execute(select(func.count(BoxResponsibility.id)).where(BoxResponsibility.user_id == user.id)).scalar_one()
    )
    added = int(db.execute(select(func.count(SampleBatch.id)).where(SampleBatch.added_by_id == user.id)).scalar_one())
    resp = int(
        db.execute(select(func.count(SampleBatch.id)).where(SampleBatch.responsible_user_id == user.id)).scalar_one()
    )
    last_act = db.execute(
        select(func.max(ActivityLog.created_at)).where(ActivityLog.performed_by_id == user.id)
    ).scalar_one_or_none()
    return UserDetailOut(
        **UserOut.model_validate(user).model_dump(),
        assigned_boxes_count=assigned,
        added_batches_count=added,
        responsible_batches_count=resp,
        last_activity_at=last_act,
    )


@router.get("/{user_id}/activity", response_model=list[ActivityLogOut])
def get_user_activity(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[ActivityLogOut]:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    entries = (
        db.execute(
            select(ActivityLog)
            .options(joinedload(ActivityLog.performed_by))
            .where(ActivityLog.performed_by_id == user_id)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(100)
        )
        .scalars()
        .all()
    )
    return [serialize_activity(e) for e in entries]


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UserOut:
    username = payload.username.strip().lower()
    email = payload.email.strip().lower()

    if db.execute(select(User).where(User.username == username)).scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken")
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    user = User(
        full_name=payload.full_name.strip(),
        username=username,
        email=email,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
        is_demo=False,
    )
    db.add(user)
    db.flush()

    log_activity(
        db,
        action="USER_CREATED",
        entity_type="user",
        entity_id=user.id,
        entity_label=user.username,
        description=f"Created user {user.full_name} ({user.username}) with role {user.role.value}",
        new_value={"username": user.username, "full_name": user.full_name, "email": user.email, "role": user.role.value},
        performed_by_id=current_user.id,
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: UserUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UserOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user.id == current_user.id and payload.is_active is False:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own account")

    if user.id == current_user.id and payload.role is not None and payload.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot remove your own administrator role"
        )

    prev = {
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role.value,
        "is_active": user.is_active,
    }

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.email is not None:
        new_email = payload.email.strip().lower()
        existing = db.execute(select(User).where(User.email == new_email, User.id != user.id)).scalar_one_or_none()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")
        user.email = new_email
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    password_reset = False
    if payload.password:
        user.hashed_password = hash_password(payload.password)
        password_reset = True

    new = {
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role.value,
        "is_active": user.is_active,
    }

    if prev != new or password_reset:
        action = (
            "USER_DEACTIVATED"
            if prev["is_active"] and not new["is_active"]
            else "USER_UPDATED"
        )
        log_activity(
            db,
            action=action,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
            description=f"Updated user account {user.username}" + (" (password reset)" if password_reset else ""),
            previous_value=prev,
            new_value={**new, **({"password_reset": True} if password_reset else {})},
            performed_by_id=current_user.id,
        )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)
