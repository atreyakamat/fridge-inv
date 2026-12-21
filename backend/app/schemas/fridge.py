from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.storage import FridgeStatus
from app.schemas.user import UserBrief


class FridgeCreate(BaseModel):
    code: str = Field(min_length=2, max_length=20, pattern=r"^[A-Za-z0-9_-]+$")
    name: str = Field(min_length=2, max_length=120)
    location: str = Field(min_length=2, max_length=200)
    department: str | None = Field(default=None, max_length=120)
    temperature_info: str | None = Field(default=None, max_length=80)
    description: str | None = None
    notes: str | None = None
    status: FridgeStatus = FridgeStatus.ACTIVE


class FridgeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    location: str | None = Field(default=None, min_length=2, max_length=200)
    department: str | None = Field(default=None, max_length=120)
    temperature_info: str | None = Field(default=None, max_length=80)
    description: str | None = None
    notes: str | None = None
    status: FridgeStatus | None = None


class FridgeStats(BaseModel):
    total_units: int
    total_trays: int
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    active_batches: int
    occupancy_percentage: float


class FridgeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    location: str
    department: str | None = None
    temperature_info: str | None
    description: str | None
    notes: str | None = None
    status: FridgeStatus
    is_demo: bool
    created_by: UserBrief | None = None
    created_at: datetime
    updated_at: datetime
    stats: FridgeStats
