from datetime import datetime
from typing import Any

from pydantic import BaseModel

from app.schemas.user import UserBrief


class ActivityLogOut(BaseModel):
    id: int
    action: str
    entity_type: str
    entity_id: str
    entity_label: str | None
    description: str | None
    previous_value: dict[str, Any] | None
    new_value: dict[str, Any] | None
    performed_by: UserBrief | None = None
    created_at: datetime


class PaginatedActivityOut(BaseModel):
    items: list[ActivityLogOut]
    total: int
    page: int
    page_size: int
    total_pages: int
