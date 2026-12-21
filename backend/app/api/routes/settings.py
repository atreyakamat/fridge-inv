from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_admin
from app.db.session import get_db
from app.models.setting import AppSetting
from app.models.user import User
from app.schemas.setting import DemoResetRequest, SettingOut, SettingsUpdateRequest
from app.services.activity import log_activity
from app.services.seed import ensure_default_settings, reset_demo_data

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("", response_model=list[SettingOut])
def get_settings_list(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SettingOut]:
    ensure_default_settings(db)
    db.commit()
    rows = db.execute(select(AppSetting).order_by(AppSetting.key)).scalars().all()
    return [
        SettingOut(key=r.key, value=r.value, description=r.description, updated_at=r.updated_at)
        for r in rows
    ]


@router.put("", response_model=list[SettingOut])
def update_settings(
    payload: SettingsUpdateRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[SettingOut]:
    ensure_default_settings(db)
    changed: dict[str, dict[str, str]] = {}
    for key, value in payload.settings.items():
        row = db.get(AppSetting, key)
        if row is not None and row.value != value:
            changed[key] = {"from": row.value, "to": value}
            row.value = value
    if changed:
        log_activity(
            db,
            action="SETTINGS_UPDATED",
            entity_type="settings",
            entity_id="global",
            entity_label="Laboratory Settings",
            description=f"Updated setting(s): {', '.join(changed.keys())}",
            new_value=changed,
            performed_by_id=current_user.id,
        )
    db.commit()
    rows = db.execute(select(AppSetting).order_by(AppSetting.key)).scalars().all()
    return [
        SettingOut(key=r.key, value=r.value, description=r.description, updated_at=r.updated_at)
        for r in rows
    ]


@router.post("/reset-demo-data")
def reset_demo(
    payload: DemoResetRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if payload.confirmation.strip().upper() != "RESET":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please type RESET to confirm resetting demonstration data",
        )
    result = reset_demo_data(db, actor=current_user)
    return {"message": "Demonstration data has been safely reset.", "summary": result}
