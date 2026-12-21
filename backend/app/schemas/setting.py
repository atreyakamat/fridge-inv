from datetime import datetime

from pydantic import BaseModel


class SettingOut(BaseModel):
    key: str
    value: str
    description: str | None
    updated_at: datetime


class SettingsUpdateRequest(BaseModel):
    settings: dict[str, str]


class DemoResetRequest(BaseModel):
    confirmation: str
