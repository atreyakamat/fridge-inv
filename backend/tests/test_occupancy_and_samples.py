from tests.conftest import auth_headers


def _setup_fridge(client, headers, code="F01"):
    resp = client.post(
        "/api/v1/fridges",
        headers=headers,
        json={"code": code, "name": f"Fridge {code}", "location": "Lab 1"},
    )
    assert resp.status_code == 201
    return resp.json()


def test_empty_occupied_multiple_batches_and_recalculation(client, users):
    admin_h = auth_headers(client, "admin")
    alice_h = auth_headers(client, "alice")
    bob_h = auth_headers(client, "bob")

    _setup_fridge(client, admin_h)
    box = client.get("/api/v1/boxes/by-code/F01-A3-T2-B4", headers=admin_h).json()
    assert box["status"] == "EMPTY"
    assert box["active_batch_count"] == 0

    # Alice registers first batch in box
    b1 = client.post(
        "/api/v1/samples",
        headers=alice_h,
        json={
            "box_id": box["id"],
            "serial_from": "S10001",
            "serial_to": "S10050",
            "source_project": "Proj A",
            "sample_type": "Serum",
            "date_stored": "2026-12-01",
        },
    )
    assert b1.status_code == 201, b1.text
    b1_data = b1.json()
    assert b1_data["added_by"]["username"] == "alice"

    box_after_1 = client.get(f"/api/v1/boxes/{box['id']}", headers=bob_h).json()
    # Must still appear OCCUPIED even when another user (bob) is logged in
    assert box_after_1["status"] == "OCCUPIED"
    assert box_after_1["active_batch_count"] == 1

    # Bob registers a second batch in the SAME box with overlapping warning check
    overlap_resp = client.post(
        "/api/v1/samples",
        headers=bob_h,
        json={
            "box_id": box["id"],
            "serial_from": "S10040",
            "serial_to": "S10080",
            "source_project": "Proj B",
            "date_stored": "2026-12-02",
        },
    )
    assert overlap_resp.status_code == 409

    # Register non-overlapping text-based serial batch in same box
    b2 = client.post(
        "/api/v1/samples",
        headers=bob_h,
        json={
            "box_id": box["id"],
            "serial_from": "IMM-001",
            "serial_to": "IMM-025",
            "source_project": "Proj B",
            "sample_type": "Plasma",
            "date_stored": "2026-12-02",
            "responsible_user_id": users["bob"].id,
        },
    )
    assert b2.status_code == 201, b2.text

    box_after_2 = client.get(f"/api/v1/boxes/{box['id']}", headers=admin_h).json()
    assert box_after_2["status"] == "OCCUPIED"
    assert box_after_2["active_batch_count"] == 2

    # Archive first batch -> box must STILL be OCCUPIED
    arch1 = client.post(f"/api/v1/samples/{b1_data['id']}/archive", headers=alice_h)
    assert arch1.status_code == 200
    assert client.get(f"/api/v1/boxes/{box['id']}", headers=admin_h).json()["status"] == "OCCUPIED"

    # Cannot reserve or mark unavailable an occupied box
    assert client.post(f"/api/v1/boxes/{box['id']}/reserve", headers=admin_h, json={}).status_code == 400
    assert client.post(f"/api/v1/boxes/{box['id']}/unavailable", headers=admin_h, json={}).status_code == 400

    # Cannot archive fridge with active sample batches
    fridge_id = box["fridge_id"]
    assert client.post(f"/api/v1/fridges/{fridge_id}/archive", headers=admin_h).status_code == 400

    # Archive second (last) batch -> box must recalculate back to EMPTY
    arch2 = client.post(f"/api/v1/samples/{b2.json()['id']}/archive", headers=bob_h)
    assert arch2.status_code == 200
    box_empty = client.get(f"/api/v1/boxes/{box['id']}", headers=admin_h).json()
    assert box_empty["status"] == "EMPTY"
    assert box_empty["active_batch_count"] == 0

    # Now fridge archive succeeds
    assert client.post(f"/api/v1/fridges/{fridge_id}/archive", headers=admin_h).status_code == 200


def test_sample_movement_and_box_contents_move(client, users):
    admin_h = auth_headers(client, "admin")
    _setup_fridge(client, admin_h)

    src = client.get("/api/v1/boxes/by-code/F01-A1-T1-B1", headers=admin_h).json()
    dst = client.get("/api/v1/boxes/by-code/F01-B2-T3-B2", headers=admin_h).json()

    b = client.post(
        "/api/v1/samples",
        headers=admin_h,
        json={
            "box_id": src["id"],
            "serial_from": "MOV-001",
            "serial_to": "MOV-010",
            "source_project": "Move Study",
            "date_stored": "2026-12-03",
            "responsible_user_id": users["alice"].id,
        },
    )
    assert b.status_code == 201

    # Move all contents from src -> dst
    move_resp = client.post(
        f"/api/v1/boxes/{src['id']}/move-contents",
        headers=admin_h,
        json={"target_box_id": dst["id"], "note": "Rack reorganization"},
    )
    assert move_resp.status_code == 200, move_resp.text

    src_after = client.get(f"/api/v1/boxes/{src['id']}", headers=admin_h).json()
    dst_after = client.get(f"/api/v1/boxes/{dst['id']}", headers=admin_h).json()
    assert src_after["status"] == "EMPTY"
    assert src_after["active_batch_count"] == 0
    assert dst_after["status"] == "OCCUPIED"
    assert dst_after["active_batch_count"] == 1
    assert any(u["username"] == "alice" for u in dst_after["responsible_users"])

    # Transfer single batch back to src
    batch_id = dst_after["sample_batches"][0]["id"]
    tr = client.post(
        f"/api/v1/samples/{batch_id}/transfer",
        headers=admin_h,
        json={"target_box_id": src["id"]},
    )
    assert tr.status_code == 200
    assert client.get(f"/api/v1/boxes/{dst['id']}", headers=admin_h).json()["status"] == "EMPTY"
    assert client.get(f"/api/v1/boxes/{src['id']}", headers=admin_h).json()["status"] == "OCCUPIED"
