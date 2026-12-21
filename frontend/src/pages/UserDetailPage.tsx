import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { History, Package, TestTubes } from "lucide-react";
import { apiRequest } from "../api/client";
import type { ActivityLog, UserDetail } from "../types";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { RoleBadge, cleanDescription, formatDateTime, humanizeAction, userInitials } from "../components/ui/StatusBadge";
import { StatCard } from "../components/ui/StatCard";

export function UserDetailPage() {
  const { userId } = useParams();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    Promise.all([
      apiRequest<UserDetail>(`/users/${userId}`),
      apiRequest<ActivityLog[]>(`/users/${userId}/activity`),
    ])
      .then(([u, acts]) => {
        setUser(u);
        setActivity(acts);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load user"))
      .finally(() => setLoading(false));
  }, [userId]);

  if (loading) return <LoadingSpinner label="Loading user profile..." />;
  if (error || !user) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || "User not found."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Users", to: "/users" }, { label: user.full_name }]} />

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#142338] text-base font-semibold text-white">
            {userInitials(user.full_name)}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold text-slate-900">{user.full_name}</h1>
              <RoleBadge role={user.role} />
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              <span className="font-mono">{user.username}</span> · {user.email} ·{" "}
              {user.is_active ? "Active account" : "Deactivated"}
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 text-right">
          <p>Created {formatDateTime(user.created_at)}</p>
          <p className="mt-0.5">
            Last activity: {user.last_activity_at ? formatDateTime(user.last_activity_at) : "Never"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Assigned Boxes"
          value={user.assigned_boxes_count}
          icon={<Package className="h-5 w-5" />}
          accent="teal"
        />
        <StatCard
          label="Sample Batches Added"
          value={user.added_batches_count}
          icon={<TestTubes className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Responsible Batches"
          value={user.responsible_batches_count}
          icon={<TestTubes className="h-5 w-5" />}
          accent="blue"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <History className="h-4.5 w-4.5 text-teal-600" />
            User Activity History
          </h2>
        </div>
        {activity.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No recorded actions for this user.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activity.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <div>
                  <p className="text-slate-900 font-medium">{humanizeAction(entry.action)}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {cleanDescription(entry.description)}
                    {entry.entity_label ? ` · ${entry.entity_label}` : ""}
                  </p>
                </div>
                <span className="text-xs text-slate-400">{formatDateTime(entry.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
