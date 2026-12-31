import pytest

from app.core.config import Settings
from app.services import login_limit


@pytest.fixture(autouse=True)
def _clean_limits():
    login_limit.reset_all()
    yield
    login_limit.reset_all()


def _login(client, password):
    return client.post("/api/v1/auth/login", json={"username": "alice", "password": password})


def test_repeated_wrong_passwords_are_blocked(client, users):
    for _ in range(5):
        assert _login(client, "wrong-password").status_code == 401
    assert _login(client, "Password123!").status_code == 429


def test_successful_login_resets_the_count(client, users):
    for _ in range(4):
        _login(client, "wrong-password")
    assert _login(client, "Password123!").status_code == 200
    assert _login(client, "wrong-password").status_code == 401


def test_hosted_database_url_uses_installed_driver():
    settings = Settings(ENVIRONMENT="development", DATABASE_URL="postgresql://u:p%40ss@host:5432/db")
    assert settings.DATABASE_URL == "postgresql+psycopg://u:p%40ss@host:5432/db"
