from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models.sample import SampleBatchStatus
from app.schemas.user import UserBrief


class OverlapWarning(BaseModel):
    batch_id: int
    batch_code: str
    serial_from: str
    serial_to: str
    box_location_code: str
    source_project: str


class SampleBatchCreate(BaseModel):
    box_id: int
    serial_from: str = Field(min_length=1, max_length=80)
    serial_to: str = Field(min_length=1, max_length=80)
    source_project: str = Field(min_length=1, max_length=160)
    sample_type: str | None = Field(default=None, max_length=100)
    date_stored: date
    responsible_user_id: int | None = None
    notes: str | None = None
    assign_responsible_to_box: bool = True
    allow_overlap: bool = False


class SampleBatchUpdate(BaseModel):
    serial_from: str | None = Field(default=None, min_length=1, max_length=80)
    serial_to: str | None = Field(default=None, min_length=1, max_length=80)
    source_project: str | None = Field(default=None, min_length=1, max_length=160)
    sample_type: str | None = Field(default=None, max_length=100)
    date_stored: date | None = None
    responsible_user_id: int | None = None
    notes: str | None = None
    allow_overlap: bool = False


class SampleBatchTransferRequest(BaseModel):
    target_box_id: int
    note: str | None = None
    assign_responsible_to_box: bool = True


class SampleBatchOut(BaseModel):
    id: int
    batch_code: str
    box_id: int
    box_location_code: str
    fridge_id: int
    fridge_code: str
    fridge_name: str
    unit_code: str
    tray_code: str
    box_code: str
    box_responsible_users: list[UserBrief]
    serial_from: str
    serial_to: str
    source_project: str
    sample_type: str | None
    date_stored: date
    added_by: UserBrief | None = None
    responsible_user: UserBrief | None = None
    notes: str | None
    status: SampleBatchStatus
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    overlap_warnings: list[OverlapWarning] = Field(default_factory=list)


class PaginatedSamplesOut(BaseModel):
    items: list[SampleBatchOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class PaginatedBoxesOut(BaseModel):
    items: list[dict]
    total: int
    page: int
    page_size: int
    total_pages: int
