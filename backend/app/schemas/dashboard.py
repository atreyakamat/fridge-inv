from pydantic import BaseModel

from app.schemas.activity import ActivityLogOut
from app.schemas.fridge import FridgeOut
from app.schemas.sample import SampleBatchOut


class UserOverviewStats(BaseModel):
    total: int
    active: int
    by_role: dict[str, int]


class DashboardSummaryOut(BaseModel):
    lab_name: str
    total_fridges: int
    active_fridges: int
    inactive_fridges: int
    archived_fridges: int
    total_units: int
    total_trays: int
    total_boxes: int
    occupied_boxes: int
    empty_boxes: int
    reserved_boxes: int
    unavailable_boxes: int
    active_sample_batches: int
    occupancy_percentage: float
    fridges: list[FridgeOut]
    recent_activity: list[ActivityLogOut]
    recent_samples: list[SampleBatchOut]
    user_summary: UserOverviewStats
    has_demo_data: bool
