import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Snowflake, ArrowRight, Archive, Edit2, Power, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import type { Fridge, FridgeStatus } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { EmptyState, LoadingSpinner } from "../components/ui/CommonUI";
import { FridgeStatusBadge } from "../components/ui/StatusBadge";
import { Modal } from "../components/ui/Modal";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";

interface FridgeFormState {
  code: string;
  name: string;
  location: string;
  department: string;
  temperature_info: string;
  description: string;
  notes: string;
  status: FridgeStatus;
}

const EMPTY_FORM: FridgeFormState = {
  code: "",
  name: "",
  location: "",
  department: "",
  temperature_info: "",
  description: "",
  notes: "",
  status: "ACTIVE",
};

export function FridgesPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [fridges, setFridges] = useState<Fridge[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Fridge | null>(null);
  const [form, setForm] = useState<FridgeFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<Fridge | null>(null);
  const [archiving, setArchiving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Fridge | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<Fridge[]>("/fridges", {
        params: { include_archived: includeArchived },
      });
      setFridges(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load fridges", "error");
    } finally {
      setLoading(false);
    }
  }, [includeArchived, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (searchParams.get("create") === "1" && isAdmin) {
      openCreate();
      searchParams.delete("create");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, isAdmin]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (f: Fridge) => {
    setEditing(f);
    setForm({
      code: f.code,
      name: f.name,
      location: f.location,
      department: f.department || "",
      temperature_info: f.temperature_info || "",
      description: f.description || "",
      notes: f.notes || "",
      status: f.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editing) {
        await apiRequest(`/fridges/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: form.name,
            location: form.location,
            department: form.department || null,
            temperature_info: form.temperature_info || null,
            description: form.description || null,
            notes: form.notes || null,
            status: form.status,
          }),
        });
        showToast(`Updated ${form.name}`);
      } else {
        await apiRequest("/fridges", {
          method: "POST",
          body: JSON.stringify({
            code: form.code.toUpperCase(),
            name: form.name,
            location: form.location,
            department: form.department || null,
            temperature_info: form.temperature_info || null,
            description: form.description || null,
            notes: form.notes || null,
            status: form.status,
          }),
        });
        showToast(`Added ${form.name} (25 units, 100 trays, 400 boxes created)`);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save fridge");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (f: Fridge) => {
    const nextStatus: FridgeStatus = f.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await apiRequest(`/fridges/${f.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`${f.name} marked ${nextStatus.toLowerCase()}`);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Status update failed", "error");
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await apiRequest(`/fridges/${archiveTarget.id}/archive`, { method: "POST" });
      showToast(`Archived ${archiveTarget.name}`);
      setArchiveTarget(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Cannot archive fridge", "error");
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Fridges</h1>
          <p className="mt-1 text-sm text-slate-500">
            Every fridge comes pre-built with 25 units, 100 trays, and 400 boxes.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm text-slate-600 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Show archived
          </label>
          {isAdmin && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              Add Fridge
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading fridges..." />
      ) : fridges.length === 0 ? (
        <EmptyState
          icon={<Snowflake className="h-5 w-5" />}
          title="No fridges yet"
          description="Add a fridge to automatically generate its 5×5 unit, tray, and box layout."
          action={
            isAdmin && (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" /> Add Fridge
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {fridges.map((f) => (
            <div
              key={f.id}
              className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between hover:border-teal-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Snowflake className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/fridges/${f.id}`}
                        className="text-base font-semibold text-slate-900 hover:text-teal-700 truncate block"
                      >
                        {f.name}
                      </Link>
                      <p className="text-xs text-slate-500 truncate">
                        <span className="font-mono font-medium text-slate-700">{f.code}</span>
                        {f.temperature_info ? ` · ${f.temperature_info}` : ""}
                      </p>
                    </div>
                  </div>
                  <FridgeStatusBadge status={f.status} />
                </div>

                <p className="mt-4 text-sm text-slate-600">{f.location}</p>

                <div className="mt-5">
                  <div className="flex items-baseline justify-between text-xs mb-1.5">
                    <span className="text-slate-500 tabular-nums">
                      <strong className="text-slate-900">{f.stats.occupied_boxes}</strong> of {f.stats.total_boxes} boxes used
                    </span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {f.stats.occupancy_percentage}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${f.stats.occupancy_percentage}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500 tabular-nums">
                    {f.stats.empty_boxes} empty · {f.stats.reserved_boxes} reserved · {f.stats.unavailable_boxes} unavailable
                  </p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <Link
                  to={`/storage/${f.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800"
                >
                  Open Storage <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                {isAdmin && f.status !== "ARCHIVED" && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(f)}
                      title="Edit fridge"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleToggleStatus(f)}
                      title={f.status === "ACTIVE" ? "Deactivate" : "Activate"}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                    >
                      <Power className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setArchiveTarget(f)}
                      title="Archive fridge"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(f)}
                      title="Delete fridge"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Add New Fridge"}
        subtitle={
          editing
            ? `Code: ${editing.code}`
            : "Creates 25 units (A1–E5), 100 trays (T1–T4), and 400 boxes (B1–B4) automatically."
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Fridge ID *</label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="F04"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as FridgeStatus })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Fridge Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Fridge 04"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Room / Location *</label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Lab Room 204 — West Wall"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Temperature (optional)</label>
              <input
                type="text"
                value={form.temperature_info}
                onChange={(e) => setForm({ ...form, temperature_info: e.target.value })}
                placeholder="-80°C"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Department / Lab (optional)</label>
            <input
              type="text"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              placeholder="e.g. Molecular Biology"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description (optional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What is usually stored here..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Notes (optional)</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Maintenance or access remarks..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting ? "Saving..." : editing ? "Save Changes" : "Create Fridge"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete fridge"
        message={`Permanently delete ${deleteTarget?.code} (${deleteTarget?.name}) and its 400 boxes? This cannot be undone. A fridge that has ever held samples cannot be deleted; archive it instead.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await apiRequest(`/fridges/${deleteTarget.id}`, { method: "DELETE" });
            showToast(`Deleted ${deleteTarget.code}`);
            load();
          } catch (err) {
            showToast(err instanceof Error ? err.message : "Delete failed", "error");
          } finally {
            setDeleting(false);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Fridge"
        message={
          archiveTarget
            ? `Archive ${archiveTarget.name} (${archiveTarget.code})? This is only allowed when no active samples remain inside.`
            : ""
        }
        confirmLabel="Archive"
        destructive
        loading={archiving}
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
