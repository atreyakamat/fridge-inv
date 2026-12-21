from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import get_active_batch_counts, serialize_box_summary
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.storage import Box, BoxResponsibility, BoxStatus, Fridge, FridgeStatus, Tray, Unit
from app.models.user import User
from app.schemas.storage import FridgeStorageMapOut, TrayCardOut, TrayDetailOut, UnitCardOut, UnitDetailOut

router = APIRouter(prefix="/storage", tags=["Storage Explorer"])


@router.get("/overview-3d")
def get_storage_overview_3d(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Compact payload for the interactive right-corner 3D laboratory freezer twin."""
    fridges = (
        db.execute(
            select(Fridge)
            .where(Fridge.status != FridgeStatus.ARCHIVED)
            .order_by(Fridge.code)
        )
        .scalars()
        .all()
    )
    if not fridges:
        return []

    fridge_ids = [f.id for f in fridges]
    units = (
        db.execute(
            select(Unit)
            .where(Unit.fridge_id.in_(fridge_ids))
            .order_by(Unit.fridge_id, Unit.row_label, Unit.col_number)
        )
        .scalars()
        .all()
    )
    boxes = (
        db.execute(
            select(
                Box.id,
                Box.fridge_id,
                Box.unit_id,
                Box.tray_id,
                Box.code,
                Box.location_code,
                Box.box_number,
                Box.status,
                Tray.tray_number,
                Tray.code,
            )
            .join(Tray, Box.tray_id == Tray.id)
            .where(Box.fridge_id.in_(fridge_ids))
            .order_by(Box.unit_id, Tray.tray_number, Box.box_number)
        )
        .all()
    )

    from app.api.serializers import get_active_batch_counts

    batch_counts = get_active_batch_counts(db, [int(b[0]) for b in boxes])

    # Load responsible user names per box in a single query
    resp_rows = db.execute(
        select(BoxResponsibility.box_id, User.full_name)
        .join(User, BoxResponsibility.user_id == User.id)
        .join(Box, BoxResponsibility.box_id == Box.id)
        .where(Box.fridge_id.in_(fridge_ids))
    ).all()
    resp_map: dict[int, list[str]] = {}
    for bid, fname in resp_rows:
        resp_map.setdefault(int(bid), []).append(fname)

    boxes_by_unit: dict[int, list[dict]] = {}
    for bid, fid, uid, tid, bcode, loc, bnum, bstat, tnum, tcode in boxes:
        boxes_by_unit.setdefault(int(uid), []).append(
            {
                "id": int(bid),
                "code": bcode,
                "location_code": loc,
                "box_number": int(bnum),
                "tray_number": int(tnum),
                "tray_code": tcode,
                "status": bstat.value,
                "active_batch_count": batch_counts.get(int(bid), 0),
                "owners": resp_map.get(int(bid), []),
            }
        )

    units_by_fridge: dict[int, list[dict]] = {}
    for u in units:
        u_boxes = boxes_by_unit.get(u.id, [])
        occ = sum(1 for b in u_boxes if b["status"] == BoxStatus.OCCUPIED.value)
        res = sum(1 for b in u_boxes if b["status"] == BoxStatus.RESERVED.value)
        unav = sum(1 for b in u_boxes if b["status"] == BoxStatus.UNAVAILABLE.value)
        emp = len(u_boxes) - occ - res - unav
        occ_trays = len({b["tray_number"] for b in u_boxes if b["status"] == BoxStatus.OCCUPIED.value})
        units_by_fridge.setdefault(u.fridge_id, []).append(
            {
                "id": u.id,
                "code": u.code,
                "location_code": u.location_code,
                "row_label": u.row_label,
                "col_number": u.col_number,
                "occupied_trays": occ_trays,
                "occupied_boxes": occ,
                "reserved_boxes": res,
                "unavailable_boxes": unav,
                "empty_boxes": emp,
                "boxes": u_boxes,
            }
        )

    result = []
    for f in fridges:
        u_list = units_by_fridge.get(f.id, [])
        total_b = sum(len(u["boxes"]) for u in u_list)
        occ_b = sum(u["occupied_boxes"] for u in u_list)
        res_b = sum(u["reserved_boxes"] for u in u_list)
        unav_b = sum(u["unavailable_boxes"] for u in u_list)
        result.append(
            {
                "id": f.id,
                "code": f.code,
                "name": f.name,
                "location": f.location,
                "temperature_info": f.temperature_info,
                "status": f.status.value,
                "total_boxes": total_b,
                "occupied_boxes": occ_b,
                "reserved_boxes": res_b,
                "unavailable_boxes": unav_b,
                "empty_boxes": total_b - occ_b - res_b - unav_b,
                "units": u_list,
            }
        )
    return result


@router.get("/fridges/{fridge_id}", response_model=FridgeStorageMapOut)
def get_fridge_storage_map(
    fridge_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FridgeStorageMapOut:
    fridge = db.get(Fridge, fridge_id)
    if fridge is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fridge not found")

    units = (
        db.execute(
            select(Unit)
            .where(Unit.fridge_id == fridge.id)
            .order_by(Unit.row_label, Unit.col_number)
        )
        .scalars()
        .all()
    )
    boxes = (
        db.execute(select(Box.id, Box.unit_id, Box.tray_id, Box.status).where(Box.fridge_id == fridge.id))
        .all()
    )

    unit_trays: dict[int, set[int]] = {}
    unit_occupied_trays: dict[int, set[int]] = {}
    unit_counts: dict[int, dict[BoxStatus, int]] = {}
    total_counts = {s: 0 for s in BoxStatus}

    for _, unit_id, tray_id, box_status in boxes:
        unit_trays.setdefault(unit_id, set()).add(tray_id)
        if box_status == BoxStatus.OCCUPIED:
            unit_occupied_trays.setdefault(unit_id, set()).add(tray_id)
        unit_counts.setdefault(unit_id, {})
        unit_counts[unit_id][box_status] = unit_counts[unit_id].get(box_status, 0) + 1
        total_counts[box_status] += 1

    unit_cards: list[UnitCardOut] = []
    for u in units:
        c = unit_counts.get(u.id, {})
        occ = c.get(BoxStatus.OCCUPIED, 0)
        emp = c.get(BoxStatus.EMPTY, 0)
        res = c.get(BoxStatus.RESERVED, 0)
        unav = c.get(BoxStatus.UNAVAILABLE, 0)
        unit_cards.append(
            UnitCardOut(
                id=u.id,
                code=u.code,
                location_code=u.location_code,
                row_label=u.row_label,
                col_number=u.col_number,
                total_trays=len(unit_trays.get(u.id, set())),
                occupied_trays=len(unit_occupied_trays.get(u.id, set())),
                total_boxes=occ + emp + res + unav,
                occupied_boxes=occ,
                empty_boxes=emp,
                reserved_boxes=res,
                unavailable_boxes=unav,
            )
        )

    total_boxes = sum(total_counts.values())
    occ_total = total_counts[BoxStatus.OCCUPIED]
    total_trays = sum(u.total_trays for u in unit_cards)

    return FridgeStorageMapOut(
        fridge_id=fridge.id,
        fridge_code=fridge.code,
        fridge_name=fridge.name,
        location=fridge.location,
        status=fridge.status.value,
        total_units=len(unit_cards),
        total_trays=total_trays,
        total_boxes=total_boxes,
        occupied_boxes=occ_total,
        empty_boxes=total_counts[BoxStatus.EMPTY],
        reserved_boxes=total_counts[BoxStatus.RESERVED],
        unavailable_boxes=total_counts[BoxStatus.UNAVAILABLE],
        occupancy_percentage=round((occ_total / total_boxes) * 100, 1) if total_boxes > 0 else 0.0,
        units=unit_cards,
    )


@router.get("/fridges/{fridge_id}/units/{unit_code}", response_model=UnitDetailOut)
def get_unit_detail(
    fridge_id: int,
    unit_code: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UnitDetailOut:
    fridge = db.get(Fridge, fridge_id)
    if fridge is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fridge not found")

    unit = (
        db.execute(
            select(Unit).where(Unit.fridge_id == fridge.id, Unit.code == unit_code.upper())
        ).scalar_one_or_none()
    )
    if unit is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unit not found")

    trays = (
        db.execute(select(Tray).where(Tray.unit_id == unit.id).order_by(Tray.tray_number))
        .scalars()
        .all()
    )
    boxes = (
        db.execute(
            select(Box)
            .options(
                joinedload(Box.fridge),
                joinedload(Box.unit),
                joinedload(Box.tray),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
            )
            .where(Box.unit_id == unit.id)
            .order_by(Box.tray_id, Box.box_number)
        )
        .unique()
        .scalars()
        .all()
    )
    batch_counts = get_active_batch_counts(db, [b.id for b in boxes])

    boxes_by_tray: dict[int, list[Box]] = {}
    for b in boxes:
        boxes_by_tray.setdefault(b.tray_id, []).append(b)

    tray_cards: list[TrayCardOut] = []
    occupied_trays = 0
    total_occ = total_emp = total_res = total_unav = 0

    for t in trays:
        t_boxes = boxes_by_tray.get(t.id, [])
        occ = sum(1 for b in t_boxes if b.status == BoxStatus.OCCUPIED)
        emp = sum(1 for b in t_boxes if b.status == BoxStatus.EMPTY)
        res = sum(1 for b in t_boxes if b.status == BoxStatus.RESERVED)
        unav = sum(1 for b in t_boxes if b.status == BoxStatus.UNAVAILABLE)
        if occ > 0:
            occupied_trays += 1
        total_occ += occ
        total_emp += emp
        total_res += res
        total_unav += unav

        tray_cards.append(
            TrayCardOut(
                id=t.id,
                code=t.code,
                location_code=t.location_code,
                tray_number=t.tray_number,
                total_boxes=len(t_boxes),
                occupied_boxes=occ,
                empty_boxes=emp,
                reserved_boxes=res,
                unavailable_boxes=unav,
                boxes=[serialize_box_summary(b, batch_counts.get(b.id, 0)) for b in t_boxes],
            )
        )

    return UnitDetailOut(
        id=unit.id,
        code=unit.code,
        location_code=unit.location_code,
        row_label=unit.row_label,
        col_number=unit.col_number,
        fridge_id=fridge.id,
        fridge_code=fridge.code,
        fridge_name=fridge.name,
        total_trays=len(tray_cards),
        occupied_trays=occupied_trays,
        total_boxes=total_occ + total_emp + total_res + total_unav,
        occupied_boxes=total_occ,
        empty_boxes=total_emp,
        reserved_boxes=total_res,
        unavailable_boxes=total_unav,
        trays=tray_cards,
    )


@router.get("/fridges/{fridge_id}/units/{unit_code}/trays/{tray_code}", response_model=TrayDetailOut)
def get_tray_detail(
    fridge_id: int,
    unit_code: str,
    tray_code: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TrayDetailOut:
    fridge = db.get(Fridge, fridge_id)
    if fridge is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fridge not found")

    unit = (
        db.execute(select(Unit).where(Unit.fridge_id == fridge.id, Unit.code == unit_code.upper())).scalar_one_or_none()
    )
    if unit is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unit not found")

    tray = (
        db.execute(select(Tray).where(Tray.unit_id == unit.id, Tray.code == tray_code.upper())).scalar_one_or_none()
    )
    if tray is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tray not found")

    boxes = (
        db.execute(
            select(Box)
            .options(
                joinedload(Box.fridge),
                joinedload(Box.unit),
                joinedload(Box.tray),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
            )
            .where(Box.tray_id == tray.id)
            .order_by(Box.box_number)
        )
        .unique()
        .scalars()
        .all()
    )
    batch_counts = get_active_batch_counts(db, [b.id for b in boxes])

    occ = sum(1 for b in boxes if b.status == BoxStatus.OCCUPIED)
    emp = sum(1 for b in boxes if b.status == BoxStatus.EMPTY)
    res = sum(1 for b in boxes if b.status == BoxStatus.RESERVED)
    unav = sum(1 for b in boxes if b.status == BoxStatus.UNAVAILABLE)

    return TrayDetailOut(
        id=tray.id,
        code=tray.code,
        location_code=tray.location_code,
        tray_number=tray.tray_number,
        fridge_id=fridge.id,
        fridge_code=fridge.code,
        fridge_name=fridge.name,
        unit_id=unit.id,
        unit_code=unit.code,
        total_boxes=len(boxes),
        occupied_boxes=occ,
        empty_boxes=emp,
        reserved_boxes=res,
        unavailable_boxes=unav,
        boxes=[serialize_box_summary(b, batch_counts.get(b.id, 0)) for b in boxes],
    )
