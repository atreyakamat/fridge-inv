import { useEffect, useState } from "react";
import { Save, Lock } from "lucide-react";
import { apiRequest } from "../api/client";
import type { AppSetting } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { humanizeSettingKey } from "../components/ui/StatusBadge";

export function SettingsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<AppSetting[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    apiRequest<AppSetting[]>("/settings")
      .then((rows) => {
        setSettings(rows);
        const map: Record<string, string> = {};
        rows.forEach((r) => {
          map[r.key] = r.value;
        });
        setValues(map);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest<AppSetting[]>("/settings", {
        method: "PUT",
        body: JSON.stringify({ settings: values }),
      });
      setSettings(updated);
      showToast("Laboratory settings saved");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save settings", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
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

  if (loading) return <LoadingSpinner label="Loading settings..." />;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure laboratory preferences, and update your account password.
        </p>
      </div>

      {/* Lab settings */}
      <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Laboratory Configuration</h2>
        {settings.filter((s) => !s.key.includes("demo")).map((s) => (
          <div key={s.key}>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {humanizeSettingKey(s.key)}
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={values[s.key] ?? ""}
              onChange={(e) => setValues({ ...values, [s.key]: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
            {s.description && <p className="mt-1 text-xs text-slate-500">{s.description}</p>}
          </div>
        ))}
        {isAdmin && (
          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        )}
      </form>

      {/* Change password */}
      <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <Lock className="h-4 w-4 text-slate-500" />
          Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.current_password}
              onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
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
            <label className="block text-sm font-medium text-slate-700 mb-1">Confirm New</label>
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
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          {pwSaving ? "Updating..." : "Update Password"}
        </button>
      </form>
    </div>
  );
}
