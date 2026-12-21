import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models.storage import Box, Fridge, Tray, Unit
from tests.conftest import auth_headers


def test_automatic_fridge_structure_generation(client, db_session, users):
    headers = auth_headers(client, "admin")

    for idx in (1, 2, 3):
        resp = client.post(
            "/api/v1/fridges",
            headers=headers,
            json={
                "code": f"F0{idx}",
                "name": f"Fridge 0{idx}",
                "location": f"Room {idx}",
                "temperature_info": "-80°C",
            },
        )
        assert resp.status_code == 201, resp.text
        stats = resp.json()["stats"]
        assert stats["total_units"] == 25
        assert stats["total_trays"] == 100
        assert stats["total_boxes"] == 400
        assert stats["empty_boxes"] == 400
        assert stats["occupied_boxes"] == 0

    assert db_session.execute(select(func.count(Unit.id))).scalar_one() == 75
    assert db_session.execute(select(func.count(Tray.id))).scalar_one() == 300
    assert db_session.execute(select(func.count(Box.id))).scalar_one() == 1200

    # Verify specific location identifier format F01-A3-T2-B4
    box = db_session.execute(select(Box).where(Box.location_code == "F01-A3-T2-B4")).scalar_one_or_none()
    assert box is not None
    assert box.code == "B4"


def test_location_id_and_fridge_code_uniqueness(client, db_session, users):
    headers = auth_headers(client, "admin")
    resp = client.post(
        "/api/v1/fridges",
        headers=headers,
        json={"code": "F01", "name": "Fridge 01", "location": "Lab A"},
    )
    assert resp.status_code == 201

    dup_resp = client.post(
        "/api/v1/fridges",
        headers=headers,
        json={"code": "F01", "name": "Duplicate Fridge", "location": "Lab B"},
    )
    assert dup_resp.status_code == 409

    # Enforce DB-level unique constraint on box location_code
    existing_box = db_session.execute(select(Box).where(Box.location_code == "F01-A1-T1-B1")).scalar_one()
    bad_box = Box(
        fridge_id=existing_box.fridge_id,
        unit_id=existing_box.unit_id,
        tray_id=existing_box.tray_id,
        code="B9",
        location_code="F01-A1-T1-B1",
        box_number=9,
    )
    db_session.add(bad_box)
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()
