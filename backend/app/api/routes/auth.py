from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models.setting import AppSetting
from app.models.user import User, UserRole
from app.schemas.auth import ChangePasswordRequest, LoginRequest, TokenResponse
from app.schemas.user import UserOut
from app.services import login_limit
from app.services.activity import log_activity

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/config")
def get_public_auth_config(db: Session = Depends(get_db)) -> dict:
    """Public non-sensitive UI metadata for the sign-in screen."""
    settings = get_settings()
    lab_setting = db.get(AppSetting, "lab_name")
    lab_name = lab_setting.value if lab_setting else "LabVault"
    has_admin = db.execute(select(User.id).where(User.role == UserRole.ADMIN).limit(1)).first() is not None
    show_demo = settings.demo_login_hints_enabled
    demo_accounts: list[dict[str, str]] = []
    if show_demo:
        candidates = [
            ("Admin", "admin", "AdminLab@2026"),
            ("Member", "dr.maya", "LabUser@2026"),
            ("Lab Staff", "liam.chen", "LabUser@2026"),
            ("Viewer", "viewer", "Viewer@2026"),
        ]
        existing = set(
            db.execute(
                select(User.username).where(
                    User.username.in_([c[1] for c in candidates]),
                    User.is_active.is_(True),
                )
            )
            .scalars()
            .all()
        )
        demo_accounts = [
            {"label": label, "username": username, "password": password}
            for label, username, password in candidates
            if username in existing
        ]
    return {
        "lab_name": lab_name,
        "needs_setup": not has_admin,
        "show_demo_logins": show_demo and len(demo_accounts) > 0,
        "demo_accounts": demo_accounts,
    }


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    username_clean = payload.username.strip()
    ip = request.client.host if request.client else "unknown"
    limit_name = username_clean.lower()
    login_limit.check_allowed(ip, limit_name)
    user = db.execute(select(User).where(User.username == username_clean)).scalar_one_or_none()
    if user is None:
        user = db.execute(select(User).where(User.email == username_clean)).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.hashed_password):
        login_limit.record_failure(ip, limit_name)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated. Contact an administrator.",
        )

    login_limit.clear(ip, limit_name)
    token = create_access_token(
        subject=str(user.id),
        extra_claims={"username": user.username, "role": user.role.value},
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


@router.post("/change-password", status_code=status.HTTP_200_OK)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    current_user.hashed_password = hash_password(payload.new_password)
    log_activity(
        db,
        action="USER_PASSWORD_CHANGED",
        entity_type="user",
        entity_id=current_user.id,
        entity_label=current_user.username,
        description="User updated their password",
        performed_by_id=current_user.id,
    )
    db.commit()
    return {"message": "Password updated successfully"}
