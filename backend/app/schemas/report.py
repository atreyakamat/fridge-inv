from pydantic import BaseModel


class FridgeOccupancyReportRow(BaseModel):
    fridge_id: int
    fridge_code: str
    fridge_name: str
    location: str
    status: str
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    active_batches: int
    occupancy_percentage: float


class UserUtilizationRow(BaseModel):
    user_id: int
    full_name: str
    username: str
    role: str
    assigned_boxes: int
    occupied_assigned_boxes: int
    reserved_assigned_boxes: int
    added_active_batches: int


class ProjectBreakdownRow(BaseModel):
    source_project: str
    active_batches: int
    unique_boxes: int


class ReportsOverviewOut(BaseModel):
    by_fridge: list[FridgeOccupancyReportRow]
    by_user: list[UserUtilizationRow]
    by_project: list[ProjectBreakdownRow]
