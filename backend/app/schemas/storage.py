from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.sample import SampleBatchStatus
from app.models.storage import BoxStatus
from app.schemas.user import UserBrief


class BoxResponsibilityOut(BaseModel):
    id: int
    user: UserBrief
    assigned_by: UserBrief | None = None
    assigned_at: datetime


class BoxSummaryOut(BaseModel):
    id: int
    code: str
    location_code: str
    box_number: int
    status: BoxStatus
    fridge_id: int
    fridge_code: str
    fridge_name: str
    unit_id: int
    unit_code: str
    tray_id: int
    tray_code: str
    notes: str | None
    active_batch_count: int
    responsible_users: list[UserBrief]
    updated_at: datetime


class SampleBatchInBoxOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_code: str
    serial_from: str
    serial_to: str
    source_project: str
    sample_type: str | None
    date_stored: date
    status: SampleBatchStatus
    notes: str | None
    added_by: UserBrief | None = None
    responsible_user: UserBrief | None = None
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class BoxDetailOut(BoxSummaryOut):
    created_at: datetime
    created_by: UserBrief | None = None
    sample_batches: list[SampleBatchInBoxOut]
    responsibilities: list[BoxResponsibilityOut]
    is_demo: bool


class BoxUpdateRequest(BaseModel):
    notes: str | None = None


class BoxAssignUsersRequest(BaseModel):
    user_ids: list[int] = Field(default_factory=list)


class BoxReserveRequest(BaseModel):
    user_ids: list[int] = Field(default_factory=list)
    notes: str | None = None


class BoxStatusChangeRequest(BaseModel):
    notes: str | None = None


class BoxMoveContentsRequest(BaseModel):
    target_box_id: int
    copy_responsibilities: bool = True
    release_source_responsibilities: bool = True
    note: str | None = None


class TrayCardOut(BaseModel):
    id: int
    code: str
    location_code: str
    tray_number: int
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    boxes: list[BoxSummaryOut]


class UnitCardOut(BaseModel):
    id: int
    code: str
    location_code: str
    row_label: str
    col_number: int
    total_trays: int
    occupied_trays: int
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int


class FridgeStorageMapOut(BaseModel):
    fridge_id: int
    fridge_code: str
    fridge_name: str
    location: str
    status: str
    total_units: int
    total_trays: int
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    occupancy_percentage: float
    units: list[UnitCardOut]


class UnitDetailOut(BaseModel):
    id: int
    code: str
    location_code: str
    row_label: str
    col_number: int
    fridge_id: int
    fridge_code: str
    fridge_name: str
    total_trays: int
    occupied_trays: int
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    trays: list[TrayCardOut]


class TrayDetailOut(BaseModel):
    id: int
    code: str
    location_code: str
    tray_number: int
    fridge_id: int
    fridge_code: str
    fridge_name: str
    unit_id: int
    unit_code: str
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    boxes: list[BoxSummaryOut]
