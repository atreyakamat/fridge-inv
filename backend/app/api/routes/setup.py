from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.deps import require_admin
from app.core.security import create_access_token, hash_password
from app.db.session import get_db
from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.setting import AppSetting
from app.models.storage import Box, Fridge, FridgeStatus
from app.models.user import User, UserRole
from app.schemas.auth import TokenResponse
from app.schemas.user import UserOut
from app.services.activity import log_activity
from app.services.seed import ensure_default_settings

router = APIRouter(prefix="/setup", tags=["First-Time Setup"])

# PostgreSQL transaction-scoped advisory lock key preventing concurrent initial admin creation
_SETUP_LOCK_ID = 948271635


class SetupStatusOut(BaseModel):
    needs_setup: bool
    has_admin: bool
    user_count: int
    fridge_count: int
    box_count: int
    lab_name: str
    lab_code: str


class InitialSetupRequest(BaseModel):
    lab_name: str = Field(default="My Laboratory", min_length=2, max_length=120)
    lab_code: str = Field(default="LAB-01", min_length=2, max_length=24)
    department: str | None = Field(default=None, max_length=120)
    institution: str | None = Field(default=None, max_length=160)
    physical_location: str | None = Field(default=None, max_length=200)
    contact_email: EmailStr | None = None
    description: str | None = None
    full_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=60, pattern=r"^[a-zA-Z0-9._-]+$")
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LabConfigRequest(BaseModel):
    lab_name: str = Field(min_length=2, max_length=120)
    lab_code: str = Field(default="LAB-01", min_length=2, max_length=24)
    department: str | None = Field(default=None, max_length=120)
    institution: str | None = Field(default=None, max_length=160)
    physical_location: str | None = Field(default=None, max_length=200)
    contact_email: str | None = Field(default=None, max_length=180)
    description: str | None = None


def _acquire_setup_lock(db: Session) -> None:
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _SETUP_LOCK_ID})


@router.get("/status", response_model=SetupStatusOut)
def get_setup_status(db: Session = Depends(get_db)) -> SetupStatusOut:
    """Public non-sensitive check for whether first-time administrator setup is required."""
    user_count = int(db.execute(select(func.count(User.id))).scalar_one())
    has_admin = db.execute(select(User.id).where(User.role == UserRole.ADMIN).limit(1)).first() is not None
    fridge_count = int(
        db.execute(select(func.count(Fridge.id)).where(Fridge.status != FridgeStatus.ARCHIVED)).scalar_one()
    )
    box_count = int(db.execute(select(func.count(Box.id))).scalar_one())
    lab_name_row = db.get(AppSetting, "lab_name")
    lab_code_row = db.get(AppSetting, "lab_code")

    return SetupStatusOut(
        needs_setup=(user_count == 0 or not has_admin),
        has_admin=has_admin,
        user_count=user_count,
        fridge_count=fridge_count,
        box_count=box_count,
        lab_name=lab_name_row.value if lab_name_row else "LabVault",
        lab_code=lab_code_row.value if lab_code_row else "LAB-01",
    )


@router.post("/admin", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def complete_initial_admin_setup(
    payload: InitialSetupRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Create the initial administrator account and lock initial setup atomically.

    Protected against concurrent initial registrations using a PostgreSQL advisory lock.
    """
    _acquire_setup_lock(db)

    existing_admin = db.execute(select(User.id).where(User.role == UserRole.ADMIN).limit(1)).first()
    if existing_admin is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Initial setup has already been completed. Please sign in normally.",
        )

    username = payload.username.strip().lower()
    email = payload.email.strip().lower()

    if db.execute(select(User).where(User.username == username)).scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken")
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    ensure_default_settings(db)
    for k, v in (
        ("lab_name", payload.lab_name.strip()),
        ("lab_code", payload.lab_code.strip().upper()),
        ("department", (payload.department or "").strip()),
        ("institution", (payload.institution or "").strip()),
        ("physical_location", (payload.physical_location or "").strip()),
        ("contact_email", (payload.contact_email or email).strip().lower()),
        ("description", (payload.description or "").strip()),
        ("demo_banner_enabled", "false"),
    ):
        row = db.get(AppSetting, k)
        if row:
            row.value = v

    admin = User(
        full_name=payload.full_name.strip(),
        username=username,
        email=email,
        hashed_password=hash_password(payload.password),
        role=UserRole.ADMIN,
        is_active=True,
        is_demo=False,
    )
    db.add(admin)
    db.flush()

    log_activity(
        db,
        action="USER_CREATED",
        entity_type="user",
        entity_id=admin.id,
        entity_label=admin.username,
        description=f"Completed first-time setup and created administrator {admin.full_name}",
        new_value={"username": admin.username, "role": admin.role.value, "lab_name": payload.lab_name.strip()},
        performed_by_id=admin.id,
    )
    db.commit()
    db.refresh(admin)

    token = create_access_token(
        subject=str(admin.id),
        extra_claims={"username": admin.username, "role": admin.role.value},
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(admin))


@router.put("/laboratory")
def configure_laboratory(
    payload: LabConfigRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Save laboratory configuration during setup (and editable later in Settings)."""
    ensure_default_settings(db)
    updates = {
        "lab_name": payload.lab_name.strip(),
        "lab_code": payload.lab_code.strip().upper(),
        "department": (payload.department or "").strip(),
        "institution": (payload.institution or "").strip(),
        "physical_location": (payload.physical_location or "").strip(),
        "contact_email": (payload.contact_email or "").strip(),
        "description": (payload.description or "").strip(),
    }
    for key, val in updates.items():
        row = db.get(AppSetting, key)
        if row is not None:
            row.value = val

    log_activity(
        db,
        action="SETTINGS_UPDATED",
        entity_type="settings",
        entity_id="laboratory",
        entity_label=updates["lab_name"],
        description=f"Configured laboratory profile: {updates['lab_name']} ({updates['lab_code']})",
        new_value=updates,
        performed_by_id=current_user.id,
    )
    db.commit()
    return updates


@router.get("/checklist")
def get_setup_checklist(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    users_count = int(db.execute(select(func.count(User.id))).scalar_one())
    non_admin_users = int(
        db.execute(select(func.count(User.id)).where(User.role != UserRole.ADMIN)).scalar_one()
    )
    fridges_count = int(
        db.execute(select(func.count(Fridge.id)).where(Fridge.status != FridgeStatus.ARCHIVED)).scalar_one()
    )
    boxes_count = int(
        db.execute(
            select(func.count(Box.id))
            .join(Fridge, Box.fridge_id == Fridge.id)
            .where(Fridge.status != FridgeStatus.ARCHIVED)
        ).scalar_one()
    )
    active_batches_count = int(
        db.execute(select(func.count(SampleBatch.id)).where(SampleBatch.status == SampleBatchStatus.ACTIVE)).scalar_one()
    )
    return {
        "users_count": users_count,
        "team_members_count": non_admin_users,
        "fridges_count": fridges_count,
        "boxes_count": boxes_count,
        "active_batches_count": active_batches_count,
    }
