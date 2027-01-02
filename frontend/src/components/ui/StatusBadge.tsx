import type { BoxStatus, FridgeStatus, SampleBatchStatus, UserRole } from "../../types";

const BOX_STATUS_STYLES: Record<BoxStatus, { bg: string; dot: string; label: string }> = {
  EMPTY: { bg: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-400", label: "Empty" },
  OCCUPIED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500", label: "Occupied" },
  RESERVED: { bg: "bg-violet-50 text-violet-700 border-violet-200", dot: "bg-violet-500", label: "Reserved" },
  UNAVAILABLE: { bg: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-500", label: "Unavailable" },
};

export function BoxStatusBadge({ status }: { status: BoxStatus }) {
  const s = BOX_STATUS_STYLES[status] || BOX_STATUS_STYLES.EMPTY;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.bg}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function FridgeStatusBadge({ status }: { status: FridgeStatus }) {
  const map: Record<FridgeStatus, { cls: string; dot: string; label: string }> = {
    ACTIVE: { cls: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500", label: "Active" },
    INACTIVE: { cls: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500", label: "Inactive" },
    ARCHIVED: { cls: "bg-slate-100 text-slate-600 border-slate-200", dot: "bg-slate-400", label: "Archived" },
  };
  const s = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function SampleStatusBadge({ status }: { status: SampleBatchStatus }) {
  return status === "ACTIVE" ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Archived
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const map: Record<UserRole, { cls: string; label: string }> = {
    ADMIN: { cls: "bg-[#0b2a5b]/10 text-[#0b2a5b] border-[#0b2a5b]/20", label: "Administrator" },
    MEMBER: { cls: "bg-blue-50 text-blue-700 border-blue-200", label: "Member" },
    LAB_USER: { cls: "bg-teal-50 text-teal-700 border-teal-200", label: "Lab Personnel" },
    VIEWER: { cls: "bg-slate-100 text-slate-600 border-slate-200", label: "Viewer" },
  };
  const item = map[role] || map.VIEWER;
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11.5px] font-medium ${item.cls}`}>
      {item.label}
    </span>
  );
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return formatDate(iso);
  } catch {
    return iso;
  }
}

export function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export function formatTodayLabel(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

const ACTION_LABELS: Record<string, string> = {
  FRIDGE_CREATED: "Fridge Added",
  FRIDGE_UPDATED: "Fridge Updated",
  FRIDGE_ARCHIVED: "Fridge Archived",
  BOX_UPDATED: "Box Updated",
  BOX_RESERVED: "Box Reserved",
  BOX_RELEASED: "Reservation Released",
  BOX_STATUS_CHANGED: "Box Status Changed",
  BOX_CONTENTS_MOVED: "Box Contents Moved",
  BOX_CONTENTS_RECEIVED: "Samples Received",
  RESPONSIBLE_USER_CHANGED: "Responsible Users Updated",
  SAMPLE_CREATED: "Sample Batch Registered",
  SAMPLE_UPDATED: "Sample Batch Updated",
  SAMPLE_ARCHIVED: "Sample Batch Archived",
  SAMPLE_MOVED: "Sample Batch Moved",
  USER_CREATED: "User Created",
  USER_UPDATED: "User Updated",
  USER_DEACTIVATED: "User Deactivated",
  USER_PASSWORD_CHANGED: "Password Updated",
  SETTINGS_UPDATED: "Settings Updated",
  DEMO_DATA_RESET: "Demo Data Reset",
};

export function humanizeAction(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  return action
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const SETTING_LABELS: Record<string, string> = {
  lab_name: "Laboratory Name",
  lab_code: "Facility Code",
  department: "Department",
  institution: "Institution",
  physical_location: "Physical Location",
  contact_email: "Operations Contact Email",
  description: "Description",
  demo_banner_enabled: "Show Demo Data Notice",
};

export function humanizeSettingKey(key: string): string {
  if (SETTING_LABELS[key]) return SETTING_LABELS[key];
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function cleanDescription(desc?: string | null): string {
  if (!desc) return "";
  return desc.replace(/\[DEMO\]\s*/g, "").trim();
}

export function userInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
