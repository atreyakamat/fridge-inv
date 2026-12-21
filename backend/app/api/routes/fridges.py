from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import serialize_fridge
from app.core.deps import get_current_user, require_admin
from app.db.session import get_db
from app.models.storage import Fridge, FridgeStatus
from app.models.user import User
from app.schemas.fridge import FridgeCreate, FridgeOut, FridgeUpdate
from app.services.activity import log_activity
from app.services.storage import count_active_batches_in_fridge, generate_fridge_structure

router = APIRouter(prefix="/fridges", tags=["Fridges"])


@router.get("", response_model=list[FridgeOut])
def list_fridges(
    include_archived: bool = Query(default=False),
    status_filter: FridgeStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[FridgeOut]:
    stmt = select(Fridge).options(joinedload(Fridge.created_by)).order_by(Fridge.code)
    if status_filter is not None:
        stmt = stmt.where(Fridge.status == status_filter)
    elif not include_archived:
        stmt = stmt.where(Fridge.status != FridgeStatus.ARCHIVED)

    fridges = db.execute(stmt).scalars().all()
    return [serialize_fridge(db, f) for f in fridges]


@router.get("/{fridge_id}", response_model=FridgeOut)
def get_fridge(
    fridge_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FridgeOut:
    fridge = (
        db.execute(select(Fridge).options(joinedload(Fridge.created_by)).where(Fridge.id == fridge_id))
        .scalar_one_or_none()
    )
    if fridge is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fridge not found")
    return serialize_fridge(db, fridge)


@router.post("", response_model=FridgeOut, status_code=status.HTTP_201_CREATED)
def create_fridge(
    payload: FridgeCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> FridgeOut:
    code = payload.code.strip().upper()
    existing = db.execute(select(Fridge).where(Fridge.code == code)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A fridge with code '{code}' already exists",
        )

    if payload.status == FridgeStatus.ARCHIVED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New fridges cannot be created directly in ARCHIVED status",
        )

    fridge = Fridge(
        code=code,
        name=payload.name.strip(),
        location=payload.location.strip(),
        department=payload.department.strip() if payload.department else None,
        temperature_info=payload.temperature_info.strip() if payload.temperature_info else None,
        description=payload.description.strip() if payload.description else None,
        notes=payload.notes.strip() if payload.notes else None,
        status=payload.status,
        is_demo=False,
        created_by_id=current_user.id,
    )
    db.add(fridge)
    db.flush()

    generated = generate_fridge_structure(db, fridge, is_demo=False)
    log_activity(
        db,
        action="FRIDGE_CREATED",
        entity_type="fridge",
        entity_id=fridge.id,
        entity_label=f"{fridge.code} - {fridge.name}",
        description=f"Created fridge {fridge.code} ({fridge.name}) with {generated['units']} units, {generated['trays']} trays, and {generated['boxes']} boxes",
        new_value={
            "code": fridge.code,
            "name": fridge.name,
            "location": fridge.location,
            "status": fridge.status.value,
            **generated,
        },
        performed_by_id=current_user.id,
    )
    db.commit()

    refreshed = (
        db.execute(select(Fridge).options(joinedload(Fridge.created_by)).where(Fridge.id == fridge.id)).scalar_one()
    )
    return serialize_fridge(db, refreshed)


@router.patch("/{fridge_id}", response_model=FridgeOut)
def update_fridge(
    fridge_id: int,
    payload: FridgeUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> FridgeOut:
    fridge = (
        db.execute(select(Fridge).options(joinedload(Fridge.created_by)).where(Fridge.id == fridge_id))
        .scalar_one_or_none()
    )
    if fridge is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fridge not found")

    if payload.status == FridgeStatus.ARCHIVED and fridge.status != FridgeStatus.ARCHIVED:
        active_batches = count_active_batches_in_fridge(db, fridge.id)
        if active_batches > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot archive fridge {fridge.code}: it still contains {active_batches} active sample batch(es)",
            )

    prev = {
        "name": fridge.name,
        "location": fridge.location,
        "department": fridge.department,
        "temperature_info": fridge.temperature_info,
        "description": fridge.description,
        "notes": fridge.notes,
        "status": fridge.status.value,
    }

    if payload.name is not None:
        fridge.name = payload.name.strip()
    if payload.location is not None:
        fridge.location = payload.location.strip()
    if payload.department is not None:
        fridge.department = payload.department.strip() or None
    if payload.temperature_info is not None:
        fridge.temperature_info = payload.temperature_info.strip() or None
    if payload.description is not None:
        fridge.description = payload.description.strip() or None
    if payload.notes is not None:
        fridge.notes = payload.notes.strip() or None
    if payload.status is not None:
        fridge.status = payload.status

    new = {
        "name": fridge.name,
        "location": fridge.location,
        "department": fridge.department,
        "temperature_info": fridge.temperature_info,
        "description": fridge.description,
        "notes": fridge.notes,
        "status": fridge.status.value,
    }

    if prev != new:
        action = "FRIDGE_ARCHIVED" if new["status"] == FridgeStatus.ARCHIVED.value and prev["status"] != new["status"] else "FRIDGE_UPDATED"
        log_activity(
            db,
            action=action,
            entity_type="fridge",
            entity_id=fridge.id,
            entity_label=f"{fridge.code} - {fridge.name}",
            description=f"Updated fridge {fridge.code} ({fridge.name})",
            previous_value=prev,
            new_value=new,
            performed_by_id=current_user.id,
        )
    db.commit()
    db.refresh(fridge)
    return serialize_fridge(db, fridge)


@router.post("/{fridge_id}/archive", response_model=FridgeOut)
def archive_fridge(
    fridge_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> FridgeOut:
    return update_fridge(
        fridge_id=fridge_id,
        payload=FridgeUpdate(status=FridgeStatus.ARCHIVED),
        current_user=current_user,
        db=db,
    )
