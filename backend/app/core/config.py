from functools import lru_cache
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_SECRET_KEYS = {
    "change-this-to-a-long-random-secret-key-in-production",
    "secret",
    "changeme",
    "",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "LabVault — Laboratory Fridge & Sample Storage Management"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "production"

    DATABASE_URL: str = "postgresql+psycopg://labvault:labvault_local_dev_password@localhost:5432/labvault"
    SECRET_KEY: str = "change-this-to-a-long-random-secret-key-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    JWT_ALGORITHM: str = "HS256"

    # Empty string disables cross-origin requests (recommended behind same-origin Nginx reverse proxy).
    CORS_ORIGINS: str = ""

    ENABLE_API_DOCS: bool | None = None
    SHOW_DEMO_LOGIN_HINTS: bool | None = None

    AUTO_BOOTSTRAP_ADMIN: bool = False
    ADMIN_USERNAME: str = "admin"
    ADMIN_EMAIL: str = "admin@labvault.local"
    ADMIN_FULL_NAME: str = "System Administrator"
    ADMIN_PASSWORD: str = "AdminLab@2026"

    SEED_DEMO_DATA: bool = False

    # Failed sign-ins allowed per 15 minutes before further attempts are refused.
    LOGIN_MAX_FAILURES_PER_IP: int = 5
    LOGIN_MAX_FAILURES_PER_USER: int = 20

    @field_validator("DATABASE_URL")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        """Accept the plain URL that hosted Postgres dashboards give you."""
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def api_docs_enabled(self) -> bool:
        if self.ENABLE_API_DOCS is not None:
            return self.ENABLE_API_DOCS
        return not self.is_production

    @property
    def demo_login_hints_enabled(self) -> bool:
        if self.SHOW_DEMO_LOGIN_HINTS is not None:
            return self.SHOW_DEMO_LOGIN_HINTS
        return self.SEED_DEMO_DATA and not self.is_production

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.is_production:
            if self.SECRET_KEY.strip() in _INSECURE_SECRET_KEYS or len(self.SECRET_KEY.strip()) < 32:
                raise ValueError(
                    "In production mode, SECRET_KEY must be a unique random string of at least 32 characters."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
