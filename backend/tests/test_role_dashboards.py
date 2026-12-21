from app.core.security import hash_password
from app.models.user import User, UserRole
from tests.conftest import auth_headers


def test_role_dashboards_and_member_permissions(client, db_session, users):
    member = User(
        full_name="Maya Member",
        username="maya_member",
        email="maya.member@test.local",
        hashed_password=hash_password("Password123!"),
        role=UserRole.MEMBER,
        is_active=True,
    )
    db_session.add(member)
    db_session.commit()
    db_session.refresh(member)

    admin_h = auth_headers(client, "admin")
    member_h = auth_headers(client, "maya_member")
    pers_h = auth_headers(client, "alice")
    viewer_h = auth_headers(client, "viewer")

    client.post(
        "/api/v1/fridges",
        headers=admin_h,
        json={"code": "F01", "name": "Fridge 01", "location": "Lab 1"},
    )
    box = client.get("/api/v1/boxes/by-code/F01-A1-T1-B1", headers=admin_h).json()
    other_box = client.get("/api/v1/boxes/by-code/F01-A1-T1-B2", headers=admin_h).json()

    # Admin creates batch in other_box
    client.post(
        "/api/v1/samples",
        headers=admin_h,
        json={
            "box_id": other_box["id"],
            "serial_from": "ADM-01",
            "serial_to": "ADM-05",
            "source_project": "Admin Proj",
            "date_stored": "2026-12-10",
        },
    )

    # Member can register sample in available box
    r = client.post(
        "/api/v1/samples",
        headers=member_h,
        json={
            "box_id": box["id"],
            "serial_from": "MEM-01",
            "serial_to": "MEM-10",
            "source_project": "Member Proj",
            "date_stored": "2026-12-10",
        },
    )
    assert r.status_code == 201

    # Member cannot access admin-only endpoints or edit admin's box
    assert client.get("/api/v1/users", headers=member_h).status_code == 403
    assert client.post("/api/v1/fridges", headers=member_h, json={"code": "F09", "name": "No", "location": "X"}).status_code == 403
    assert client.patch(f"/api/v1/boxes/{other_box['id']}", headers=member_h, json={"notes": "Nope"}).status_code == 403

    # Member dashboard reflects their own box & batch
    md = client.get("/api/v1/dashboard/member", headers=member_h)
    assert md.status_code == 200
    mdata = md.json()
    assert mdata["assigned_boxes_count"] == 1
    assert mdata["batches_registered_by_me"] == 1
    assert mdata["active_samples_stored"] == 1

    # Lab Personnel dashboard reflects lab summary
    pd = client.get("/api/v1/dashboard/personnel", headers=pers_h)
    assert pd.status_code == 200
    assert pd.json()["occupied_boxes_count"] == 2
    assert len(pd.json()["fridges"]) == 1

    # Notifications endpoint scoped cleanly
    assert client.get("/api/v1/dashboard/notifications", headers=admin_h).status_code == 200
    assert client.get("/api/v1/dashboard/notifications", headers=member_h).status_code == 200
    assert client.get("/api/v1/dashboard/notifications", headers=viewer_h).status_code == 200

    # Self-profile endpoint works for non-admins and tracks last_activity_at
    prof = client.get("/api/v1/users/me/profile", headers=member_h)
    assert prof.status_code == 200
    assert prof.json()["assigned_boxes_count"] == 1
    assert prof.json()["last_activity_at"] is not None

    # Admin users list includes last_activity_at
    ulist = client.get("/api/v1/users", headers=admin_h)
    assert ulist.status_code == 200
    maya_row = next(u for u in ulist.json() if u["username"] == "maya_member")
    assert maya_row["role"] == "MEMBER"
    assert maya_row["last_activity_at"] is not None
