from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import get_active_batch_counts, serialize_box_summary, serialize_sample_batch
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.sample import SampleBatch
from app.models.storage import Box, BoxResponsibility, Fridge
from app.models.user import User
from app.services.serial import serial_matches_query

router = APIRouter(prefix="/search", tags=["Search"])


@router.get("")
def global_search(
    q: str = Query(..., min_length=1),
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    query = q.strip()
    q_low = query.lower()

    # Search sample batches (serial number incl. range check, batch ID, box ID, fridge ID, project, type, responsible user, added by)
    batches = (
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
            .order_by(SampleBatch.id.desc())
        )
        .unique()
        .scalars()
        .all()
    )

    matched_samples = []
    for b in batches:
        box_resp_names = [r.user.full_name.lower() for r in b.box.responsibilities if r.user is not None]
        box_resp_usernames = [r.user.username.lower() for r in b.box.responsibilities if r.user is not None]
        added_name = b.added_by.full_name.lower() if b.added_by else ""
        added_username = b.added_by.username.lower() if b.added_by else ""
        resp_name = b.responsible_user.full_name.lower() if b.responsible_user else ""
        resp_username = b.responsible_user.username.lower() if b.responsible_user else ""

        if (
            q_low in b.batch_code.lower()
            or q_low in b.source_project.lower()
            or (b.sample_type and q_low in b.sample_type.lower())
            or q_low in b.box.location_code.lower()
            or q_low in b.box.fridge.code.lower()
            or q_low in b.box.fridge.name.lower()
            or q_low in added_name
            or q_low in added_username
            or q_low in resp_name
            or q_low in resp_username
            or any(q_low in n for n in box_resp_names)
            or any(q_low in n for n in box_resp_usernames)
            or serial_matches_query(query, b.serial_from, b.serial_to)
        ):
            matched_samples.append(b)
            if len(matched_samples) >= limit:
                break

    # Search boxes (by location code, fridge code/name, notes, responsible user)
    boxes = (
        db.execute(
            select(Box)
            .options(
                joinedload(Box.fridge),
                joinedload(Box.unit),
                joinedload(Box.tray),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
            )
            .order_by(Box.location_code)
        )
        .unique()
        .scalars()
        .all()
    )

    matched_boxes = []
    for box in boxes:
        resp_names = [r.user.full_name.lower() for r in box.responsibilities if r.user is not None]
        resp_usernames = [r.user.username.lower() for r in box.responsibilities if r.user is not None]
        if (
            q_low in box.location_code.lower()
            or q_low in box.fridge.code.lower()
            or q_low in box.fridge.name.lower()
            or (box.notes and q_low in box.notes.lower())
            or any(q_low in n for n in resp_names)
            or any(q_low in n for n in resp_usernames)
        ):
            matched_boxes.append(box)
            if len(matched_boxes) >= limit:
                break

    batch_counts = get_active_batch_counts(db, [b.id for b in matched_boxes])

    # Search fridges
    fridges = (
        db.execute(
            select(Fridge)
            .where(
                Fridge.code.ilike(f"%{query}%")
                | Fridge.name.ilike(f"%{query}%")
                | Fridge.location.ilike(f"%{query}%")
            )
            .order_by(Fridge.code)
        )
        .scalars()
        .all()
    )

    return {
        "query": query,
        "samples": [serialize_sample_batch(b).model_dump() for b in matched_samples],
        "boxes": [serialize_box_summary(box, batch_counts.get(box.id, 0)).model_dump() for box in matched_boxes],
        "fridges": [
            {
                "id": f.id,
                "code": f.code,
                "name": f.name,
                "location": f.location,
                "status": f.status.value,
            }
            for f in fridges
        ],
    }
