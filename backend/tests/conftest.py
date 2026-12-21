import os

os.environ.setdefault("ENVIRONMENT", "development")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.user import User, UserRole


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def users(db_session):
    admin = User(
        full_name="Test Admin",
        username="admin",
        email="admin@test.local",
        hashed_password=hash_password("Password123!"),
        role=UserRole.ADMIN,
        is_active=True,
    )
    lab1 = User(
        full_name="Alice Researcher",
        username="alice",
        email="alice@test.local",
        hashed_password=hash_password("Password123!"),
        role=UserRole.LAB_USER,
        is_active=True,
    )
    lab2 = User(
        full_name="Bob Scientist",
        username="bob",
        email="bob@test.local",
        hashed_password=hash_password("Password123!"),
        role=UserRole.LAB_USER,
        is_active=True,
    )
    viewer = User(
        full_name="Vera Viewer",
        username="viewer",
        email="viewer@test.local",
        hashed_password=hash_password("Password123!"),
        role=UserRole.VIEWER,
        is_active=True,
    )
    db_session.add_all([admin, lab1, lab2, viewer])
    db_session.commit()
    for u in (admin, lab1, lab2, viewer):
        db_session.refresh(u)
    return {"admin": admin, "alice": lab1, "bob": lab2, "viewer": viewer}


def auth_headers(client: TestClient, username: str, password: str = "Password123!") -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
