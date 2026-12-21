export type UserRole = "ADMIN" | "LAB_USER" | "MEMBER" | "VIEWER";
export type FridgeStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";
export type BoxStatus = "EMPTY" | "OCCUPIED" | "RESERVED" | "UNAVAILABLE";
export type SampleBatchStatus = "ACTIVE" | "ARCHIVED";

export interface UserBrief {
  id: number;
  full_name: string;
  username: string;
  role: UserRole;
  is_active: boolean;
}

export interface User extends UserBrief {
  email: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserDetail extends User {
  assigned_boxes_count: number;
  added_batches_count: number;
  responsible_batches_count: number;
  last_activity_at: string | null;
}

export interface FridgeStats {
  total_units: number;
  total_trays: number;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  active_batches: number;
  occupancy_percentage: number;
}

export interface Fridge {
  id: number;
  code: string;
  name: string;
  location: string;
  department: string | null;
  temperature_info: string | null;
  description: string | null;
  notes: string | null;
  status: FridgeStatus;
  is_demo: boolean;
  created_by: UserBrief | null;
  created_at: string;
  updated_at: string;
  stats: FridgeStats;
}

export interface BoxResponsibility {
  id: number;
  user: UserBrief;
  assigned_by: UserBrief | null;
  assigned_at: string;
}

export interface BoxSummary {
  id: number;
  code: string;
  location_code: string;
  box_number: number;
  status: BoxStatus;
  fridge_id: number;
  fridge_code: string;
  fridge_name: string;
  unit_id: number;
  unit_code: string;
  tray_id: number;
  tray_code: string;
  notes: string | null;
  active_batch_count: number;
  responsible_users: UserBrief[];
  updated_at: string;
}

export interface SampleBatchInBox {
  id: number;
  batch_code: string;
  serial_from: string;
  serial_to: string;
  source_project: string;
  sample_type: string | null;
  date_stored: string;
  status: SampleBatchStatus;
  notes: string | null;
  added_by: UserBrief | null;
  responsible_user: UserBrief | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface BoxDetail extends BoxSummary {
  created_at: string;
  created_by: UserBrief | null;
  sample_batches: SampleBatchInBox[];
  responsibilities: BoxResponsibility[];
  is_demo: boolean;
}

export interface UnitCard {
  id: number;
  code: string;
  location_code: string;
  row_label: string;
  col_number: number;
  total_trays: number;
  occupied_trays: number;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
}

export interface TrayCard {
  id: number;
  code: string;
  location_code: string;
  tray_number: number;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  boxes: BoxSummary[];
}

export interface FridgeStorageMap {
  fridge_id: number;
  fridge_code: string;
  fridge_name: string;
  location: string;
  status: FridgeStatus;
  total_units: number;
  total_trays: number;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  occupancy_percentage: number;
  units: UnitCard[];
}

export interface UnitDetail {
  id: number;
  code: string;
  location_code: string;
  row_label: string;
  col_number: number;
  fridge_id: number;
  fridge_code: string;
  fridge_name: string;
  total_trays: number;
  occupied_trays: number;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  trays: TrayCard[];
}

export interface TrayDetail {
  id: number;
  code: string;
  location_code: string;
  tray_number: number;
  fridge_id: number;
  fridge_code: string;
  fridge_name: string;
  unit_id: number;
  unit_code: string;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  boxes: BoxSummary[];
}

export interface OverlapWarning {
  batch_id: number;
  batch_code: string;
  serial_from: string;
  serial_to: string;
  box_location_code: string;
  source_project: string;
}

export interface SampleBatch {
  id: number;
  batch_code: string;
  box_id: number;
  box_location_code: string;
  fridge_id: number;
  fridge_code: string;
  fridge_name: string;
  unit_code: string;
  tray_code: string;
  box_code: string;
  box_responsible_users: UserBrief[];
  serial_from: string;
  serial_to: string;
  source_project: string;
  sample_type: string | null;
  date_stored: string;
  added_by: UserBrief | null;
  responsible_user: UserBrief | null;
  notes: string | null;
  status: SampleBatchStatus;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  overlap_warnings: OverlapWarning[];
}

export interface ActivityLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string;
  entity_label: string | null;
  description: string | null;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  performed_by: UserBrief | null;
  created_at: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface DashboardSummary {
  lab_name: string;
  total_fridges: number;
  active_fridges: number;
  inactive_fridges: number;
  archived_fridges: number;
  total_units: number;
  total_trays: number;
  total_boxes: number;
  occupied_boxes: number;
  empty_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  active_sample_batches: number;
  occupancy_percentage: number;
  fridges: Fridge[];
  recent_activity: ActivityLog[];
  recent_samples: SampleBatch[];
  user_summary: {
    total: number;
    active: number;
    by_role: Record<string, number>;
  };
  has_demo_data: boolean;
}

export interface ReportsOverview {
  by_fridge: {
    fridge_id: number;
    fridge_code: string;
    fridge_name: string;
    location: string;
    status: string;
    total_boxes: number;
    occupied_boxes: number;
    empty_boxes: number;
    reserved_boxes: number;
    unavailable_boxes: number;
    active_batches: number;
    occupancy_percentage: number;
  }[];
  by_user: {
    user_id: number;
    full_name: string;
    username: string;
    role: string;
    assigned_boxes: number;
    occupied_assigned_boxes: number;
    reserved_assigned_boxes: number;
    added_active_batches: number;
  }[];
  by_project: {
    source_project: string;
    active_batches: number;
    unique_boxes: number;
  }[];
}

export interface AppSetting {
  key: string;
  value: string;
  description: string | null;
  updated_at: string;
}

export interface GlobalSearchResult {
  query: string;
  samples: SampleBatch[];
  boxes: BoxSummary[];
  fridges: {
    id: number;
    code: string;
    name: string;
    location: string;
    status: FridgeStatus;
  }[];
}

export interface MemberDashboard {
  assigned_boxes_count: number;
  batches_registered_by_me: number;
  active_samples_stored: number;
  reserved_boxes_count: number;
  recent_activity_count: number;
  assigned_boxes: BoxSummary[];
  recent_samples: SampleBatch[];
  recent_activity: ActivityLog[];
}

export interface PersonnelDashboard {
  lab_name: string;
  assigned_boxes_count: number;
  occupied_boxes_count: number;
  available_boxes_count: number;
  batches_registered_by_me: number;
  recently_handled_count: number;
  fridges: Fridge[];
  recently_used_boxes: BoxSummary[];
  recent_activity: ActivityLog[];
}

export interface SetupStatus {
  needs_setup: boolean;
  has_admin: boolean;
  user_count: number;
  fridge_count: number;
  box_count: number;
  lab_name: string;
  lab_code: string;
}

export interface SetupChecklist {
  users_count: number;
  team_members_count: number;
  fridges_count: number;
  boxes_count: number;
  active_batches_count: number;
}

export interface Box3D {
  id: number;
  code: string;
  location_code: string;
  box_number: number;
  tray_number: number;
  tray_code: string;
  status: BoxStatus;
  active_batch_count: number;
  owners: string[];
}

export interface Unit3D {
  id: number;
  code: string;
  location_code: string;
  row_label: string;
  col_number: number;
  occupied_trays: number;
  occupied_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  empty_boxes: number;
  boxes: Box3D[];
}

export interface Fridge3D {
  id: number;
  code: string;
  name: string;
  location: string;
  temperature_info: string | null;
  status: FridgeStatus;
  total_boxes: number;
  occupied_boxes: number;
  reserved_boxes: number;
  unavailable_boxes: number;
  empty_boxes: number;
  units: Unit3D[];
}
