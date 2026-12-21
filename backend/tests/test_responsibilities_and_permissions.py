from tests.conftest import auth_headers


def test_responsible_users_and_added_by_separation(client, users):
    admin_h = auth_headers(client, "admin")
    alice_h = auth_headers(client, "alice")
    bob_h = auth_headers(client, "bob")
    viewer_h = auth_headers(client, "viewer")

    fridge = client.post(
        "/api/v1/fridges",
        headers=admin_h,
        json={"code": "F01", "name": "Fridge 01", "location": "Lab 1"},
    ).json()
    assert fridge["code"] == "F01"

    box = client.get("/api/v1/boxes/by-code/F01-A2-T1-B1", headers=admin_h).json()

    # Alice registers a batch where Bob is responsible
    b = client.post(
        "/api/v1/samples",
        headers=alice_h,
        json={
            "box_id": box["id"],
            "serial_from": "RESP-001",
            "serial_to": "RESP-020",
            "source_project": "Accountability Study",
            "date_stored": "2026-12-05",
            "responsible_user_id": users["bob"].id,
        },
    ).json()
    assert b["added_by"]["username"] == "alice"
    assert b["responsible_user"]["username"] == "bob"

    box_detail = client.get(f"/api/v1/boxes/{box['id']}", headers=admin_h).json()
    assert [u["username"] for u in box_detail["responsible_users"]] == ["bob"]

    # Assign multiple responsible users (Alice + Bob)
    upd = client.put(
        f"/api/v1/boxes/{box['id']}/responsible-users",
        headers=admin_h,
        json={"user_ids": [users["alice"].id, users["bob"].id]},
    )
    assert upd.status_code == 200
    assert sorted(u["username"] for u in upd.json()["responsible_users"]) == ["alice", "bob"]

    # Permission checks: Viewer is read-only
    assert client.get(f"/api/v1/boxes/{box['id']}", headers=viewer_h).status_code == 200
    assert (
        client.post(
            "/api/v1/fridges",
            headers=viewer_h,
            json={"code": "F09", "name": "No", "location": "No"},
        ).status_code
        == 403
    )
    assert (
        client.patch(f"/api/v1/boxes/{box['id']}", headers=viewer_h, json={"notes": "Nope"}).status_code == 403
    )
    assert (
        client.post(
            "/api/v1/samples",
            headers=viewer_h,
            json={
                "box_id": box["id"],
                "serial_from": "V1",
                "serial_to": "V2",
                "source_project": "No",
                "date_stored": "2026-12-05",
            },
        ).status_code
        == 403
    )

    # Lab user cannot create fridges or manage users
    assert (
        client.post(
            "/api/v1/fridges",
            headers=alice_h,
            json={"code": "F02", "name": "Nope", "location": "No"},
        ).status_code
        == 403
    )
    assert client.get("/api/v1/users", headers=alice_h).status_code == 403

    # Bob can edit a box he is responsible for; Alice can too after multi-assignment
    assert client.patch(f"/api/v1/boxes/{box['id']}", headers=bob_h, json={"notes": "Updated by Bob"}).status_code == 200
    assert (
        client.patch(f"/api/v1/boxes/{box['id']}", headers=alice_h, json={"notes": "Updated by Alice"}).status_code
        == 200
    )


def test_global_search_and_activity_log(client, users):
    admin_h = auth_headers(client, "admin")
    alice_h = auth_headers(client, "alice")

    client.post(
        "/api/v1/fridges",
        headers=admin_h,
        json={"code": "F01", "name": "Fridge 01", "location": "Lab 1"},
    )
    box = client.get("/api/v1/boxes/by-code/F01-C1-T4-B2", headers=admin_h).json()
    client.post(
        "/api/v1/samples",
        headers=alice_h,
        json={
            "box_id": box["id"],
            "serial_from": "S10001",
            "serial_to": "S10050",
            "source_project": "GEN-999",
            "sample_type": "DNA Extract",
            "date_stored": "2026-12-05",
            "responsible_user_id": users["bob"].id,
        },
    )

    # Range search for serial S10025 inside S10001..S10050
    res = client.get("/api/v1/search?q=S10025", headers=admin_h)
    assert res.status_code == 200
    data = res.json()
    assert len(data["samples"]) == 1
    assert data["samples"][0]["box_location_code"] == "F01-C1-T4-B2"
    assert data["samples"][0]["added_by"]["username"] == "alice"
    assert data["samples"][0]["responsible_user"]["username"] == "bob"

    # Activity log captured fridge creation + sample creation
    act = client.get("/api/v1/activity", headers=admin_h)
    assert act.status_code == 200
    actions = [a["action"] for a in act.json()["items"]]
    assert "FRIDGE_CREATED" in actions
    assert "SAMPLE_CREATED" in actions

    # Activity log is append-only (no DELETE / PUT / PATCH)
    assert client.delete("/api/v1/activity/1", headers=admin_h).status_code in (404, 405)
