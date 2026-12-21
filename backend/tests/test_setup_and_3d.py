from tests.conftest import auth_headers


def test_first_time_setup_and_3d_overview(client):
    # Blank DB requires setup
    st = client.get("/api/v1/setup/status")
    assert st.status_code == 200
    assert st.json()["needs_setup"] is True
    assert st.json()["user_count"] == 0

    # Complete first-time admin setup
    setup_resp = client.post(
        "/api/v1/setup/admin",
        json={
            "lab_name": "Genomics Core Lab",
            "lab_code": "GCL-01",
            "full_name": "Dr. Clara Hayes",
            "username": "clara",
            "email": "clara@genomics-lab.org",
            "password": "StrongPassword@2026",
        },
    )
    assert setup_resp.status_code == 201, setup_resp.text
    token = setup_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Subsequent setup attempts MUST be rejected (403)
    locked = client.post(
        "/api/v1/setup/admin",
        json={
            "lab_name": "Hijack Lab",
            "full_name": "Evil User",
            "username": "evil",
            "email": "evil@evil.org",
            "password": "EvilPassword@2026",
        },
    )
    assert locked.status_code == 403

    # Status now reflects setup completed
    st2 = client.get("/api/v1/setup/status").json()
    assert st2["needs_setup"] is False
    assert st2["has_admin"] is True
    assert st2["lab_name"] == "Genomics Core Lab"

    # Admin creates a user and a fridge
    u = client.post(
        "/api/v1/users",
        headers=headers,
        json={
            "full_name": "Sam Operator",
            "username": "sam",
            "email": "sam@genomics-lab.org",
            "role": "LAB_USER",
            "password": "StrongPassword@2026",
        },
    )
    assert u.status_code == 201

    f = client.post(
        "/api/v1/fridges",
        headers=headers,
        json={"code": "F01", "name": "Fridge 01", "location": "Main Bay", "temperature_info": "-80°C"},
    )
    assert f.status_code == 201

    # 3D overview returns all 25 units and 400 boxes for the fridge
    ov = client.get("/api/v1/storage/overview-3d", headers=headers)
    assert ov.status_code == 200
    data = ov.json()
    assert len(data) == 1
    assert data[0]["total_boxes"] == 400
    assert len(data[0]["units"]) == 25
    assert len(data[0]["units"][0]["boxes"]) == 16

    # Checklist updates live
    chk = client.get("/api/v1/setup/checklist", headers=headers).json()
    assert chk["users_count"] == 2
    assert chk["team_members_count"] == 1
    assert chk["fridges_count"] == 1
    assert chk["boxes_count"] == 400
    assert chk["active_batches_count"] == 0

    # Verify new lab personnel can sign in
    sam_h = auth_headers(client, "sam", "StrongPassword@2026")
    assert client.get("/api/v1/dashboard/personnel", headers=sam_h).status_code == 200
