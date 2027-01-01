import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Edit2, Power, ShieldAlert, Search, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import type { UserDetail, UserRole } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { TableSkeleton } from "../components/ui/CommonUI";
import { RoleBadge, formatRelativeTime, userInitials } from "../components/ui/StatusBadge";
import { Modal } from "../components/ui/Modal";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";

export function UsersPage() {
  const { isAdmin, user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [users, setUsers] = useState<UserDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "">("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserDetail | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    email: "",
    role: "MEMBER" as UserRole,
    password: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<UserDetail | null>(null);
  const [toggling, setToggling] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserDetail | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const res = await apiRequest<UserDetail[]>("/users", {
        params: { search: search.trim() || undefined, role: roleFilter || undefined },
      });
      setUsers(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load users", "error");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, search, roleFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ full_name: "", username: "", email: "", role: "MEMBER", password: "" });
    setFormError(null);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get("create") === "1" && isAdmin) {
      openCreate();
      searchParams.delete("create");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 flex items-center gap-2.5">
        <ShieldAlert className="h-5 w-5 shrink-0" />
        <span>Administrator privileges are required to manage laboratory users.</span>
      </div>
    );
  }

  const openEdit = (u: UserDetail) => {
    setEditing(u);
    setForm({ full_name: u.full_name, username: u.username, email: u.email, role: u.role, password: "" });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editing) {
        await apiRequest(`/users/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            role: form.role,
            ...(form.password ? { password: form.password } : {}),
          }),
        });
        showToast(`Updated ${form.full_name}`);
      } else {
        await apiRequest("/users", {
          method: "POST",
          body: JSON.stringify(form),
        });
        showToast(`Created user ${form.username}`);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await apiRequest(`/users/${toggleTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !toggleTarget.is_active }),
      });
      showToast(`${toggleTarget.full_name} ${toggleTarget.is_active ? "deactivated" : "reactivated"}`);
      setToggleTarget(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setToggling(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/users/${deleteTarget.id}`, { method: "DELETE" });
      showToast(`Deleted ${deleteTarget.full_name}`);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">User Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage administrators, members, lab personnel, and read-only viewers.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E]"
        >
          <Plus className="h-4 w-4" />
          Create User
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, username, or email..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as UserRole | "")}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Roles</option>
          <option value="ADMIN">Administrator</option>
          <option value="MEMBER">Member</option>
          <option value="LAB_USER">Lab Personnel</option>
          <option value="VIEWER">Viewer</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Assigned Storage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Activity</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Link to={`/users/${u.id}`} className="inline-flex items-center gap-2.5 group">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#142338]/8 text-[#142338] text-xs font-semibold">
                          {userInitials(u.full_name)}
                        </span>
                        <span className="font-semibold text-slate-900 group-hover:text-teal-700">
                          {u.full_name}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">{u.username}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{u.email}</td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {u.assigned_boxes_count} box{u.assigned_boxes_count === 1 ? "" : "es"} ·{" "}
                      {u.added_batches_count} batch{u.added_batches_count === 1 ? "" : "es"}
                    </td>
                    <td className="px-4 py-3.5">
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {u.last_activity_at ? formatRelativeTime(u.last_activity_at) : "Never"}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(u)}
                          title="Edit user"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {currentUser?.id !== u.id && (
                          <button
                            onClick={() => setToggleTarget(u)}
                            title={u.is_active ? "Deactivate user" : "Activate user"}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        )}
                        {currentUser?.id !== u.id && (
                          <button
                            onClick={() => setDeleteTarget(u)}
                            title="Delete user"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit User: ${editing.username}` : "Create Laboratory User"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Username *</label>
              <input
                required
                disabled={Boolean(editing)}
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="j.doe"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="ADMIN">Administrator</option>
                <option value="MEMBER">Member</option>
                <option value="LAB_USER">Lab Personnel</option>
                <option value="VIEWER">Viewer (Read-only)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {editing ? "New Password (leave blank to keep current)" : "Password * (min 8 chars)"}
            </label>
            <input
              type="password"
              required={!editing}
              minLength={8}
              maxLength={72}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E] disabled:opacity-60"
            >
              {submitting ? "Saving..." : editing ? "Save Changes" : "Create User"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.is_active ? "Deactivate User Account" : "Reactivate User Account"}
        message={
          toggleTarget?.is_active
            ? `Deactivate ${toggleTarget.full_name} (@${toggleTarget.username})? They will no longer be able to sign in, while their historical records stay preserved.`
            : `Reactivate ${toggleTarget?.full_name} (@${toggleTarget?.username}) so they can sign in again?`
        }
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Reactivate"}
        destructive={Boolean(toggleTarget?.is_active)}
        loading={toggling}
        onConfirm={confirmToggleActive}
        onCancel={() => setToggleTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete user"
        message={`Permanently delete ${deleteTarget?.full_name} (@${deleteTarget?.username})? This cannot be undone. People with sample history cannot be deleted; deactivate them instead.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
