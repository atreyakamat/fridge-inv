import { useEffect, useState } from "react";
import { Lock, Package, TestTubes, Clock } from "lucide-react";
import { apiRequest } from "../api/client";
import type { ActivityLog, UserDetail } from "../types";
import { useToast } from "../context/ToastContext";
import { DashboardSkeleton } from "../components/ui/CommonUI";
import { StatCard } from "../components/ui/StatCard";
import {
  RoleBadge,
  cleanDescription,
  formatDateTime,
  humanizeAction,
  userInitials,
} from "../components/ui/StatusBadge";

export function ProfilePage() {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<UserDetail | null>(null);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<UserDetail>("/users/me/profile"),
      apiRequest<ActivityLog[]>("/users/me/activity"),
    ])
      .then(([p, a]) => {
        setProfile(p);
        setActivity(a.slice(0, 10));
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      showToast("New passwords do not match", "error");
      return;
    }
    setPwSaving(true);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: pwForm.current_password,
          new_password: pwForm.new_password,
        }),
      });
      setPwForm({ current_password: "", new_password: "", confirm_password: "" });
      showToast("Password updated successfully");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Password change failed", "error");
    } finally {
      setPwSaving(false);
    }
  };

  if (loading || !profile) return <DashboardSkeleton />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My Profile</h1>
        <p className="mt-1 text-sm text-slate-500">Account details, storage responsibility summary, and security.</p>
      </div>

      {/* Profile Header Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#142338] text-lg font-semibold text-white">
            {userInitials(profile.full_name)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold text-slate-900">{profile.full_name}</h2>
              <RoleBadge role={profile.role} />
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              <span className="font-mono">{profile.username}</span> · {profile.email}
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 text-right">
          <p>Member since {formatDateTime(profile.created_at)}</p>
          <p className="mt-0.5">
            Last activity: {profile.last_activity_at ? formatDateTime(profile.last_activity_at) : "None yet"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Assigned Boxes"
          value={profile.assigned_boxes_count}
          icon={<Package className="h-4.5 w-4.5" />}
          accent="teal"
        />
        <StatCard
          label="Batches Registered"
          value={profile.added_batches_count}
          icon={<TestTubes className="h-4.5 w-4.5" />}
          accent="blue"
        />
        <StatCard
          label="Responsible Batches"
          value={profile.responsible_batches_count}
          icon={<Clock className="h-4.5 w-4.5" />}
          accent="emerald"
        />
      </div>

      {/* Password Update */}
      <form
        onSubmit={handlePasswordChange}
        className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
      >
        <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
          <Lock className="h-4 w-4 text-slate-400" />
          Change Password
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.current_password}
              onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              value={pwForm.new_password}
              onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password</label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              value={pwForm.confirm_password}
              onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={pwSaving}
          className="rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E] disabled:opacity-60"
        >
          {pwSaving ? "Updating..." : "Update Password"}
        </button>
      </form>

      {/* Recent Activity */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-[15px] font-semibold text-slate-900">Recent Personal Activity</h3>
        </div>
        {activity.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">No recent activity.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activity.map((entry) => (
              <div key={entry.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{humanizeAction(entry.action)}</span>
                  <span className="text-slate-500 ml-2">{cleanDescription(entry.description)}</span>
                </div>
                <span className="text-slate-400">{formatDateTime(entry.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
