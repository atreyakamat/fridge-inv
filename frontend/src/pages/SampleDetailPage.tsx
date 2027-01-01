import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Edit2, Archive, ArrowRightLeft, MapPin, AlertTriangle, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import type { BoxSummary, Paginated, SampleBatch, UserBrief } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { BoxStatusBadge, SampleStatusBadge, formatDate, formatDateTime } from "../components/ui/StatusBadge";
import { Modal } from "../components/ui/Modal";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";

export function SampleDetailPage() {
  const { sampleId } = useParams();
  const { user, isAdmin, canWrite } = useAuth();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { showToast } = useToast();

  const [sample, setSample] = useState<SampleBatch | null>(null);
  const [users, setUsers] = useState<UserBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    serial_from: "",
    serial_to: "",
    source_project: "",
    sample_type: "",
    date_stored: "",
    responsible_user_id: "",
    notes: "",
    allow_overlap: false,
  });

  const [transferOpen, setTransferOpen] = useState(false);
  const [targetSearch, setTargetSearch] = useState("");
  const [candidates, setCandidates] = useState<BoxSummary[]>([]);
  const [targetBoxId, setTargetBoxId] = useState("");
  const [transferNote, setTransferNote] = useState("");

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!sampleId) return;
    setLoading(true);
    try {
      const res = await apiRequest<SampleBatch>(`/samples/${sampleId}`);
      setSample(res);
      setEditForm({
        serial_from: res.serial_from,
        serial_to: res.serial_to,
        source_project: res.source_project,
        sample_type: res.sample_type || "",
        date_stored: res.date_stored,
        responsible_user_id: res.responsible_user ? String(res.responsible_user.id) : "",
        notes: res.notes || "",
        allow_overlap: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample batch");
    } finally {
      setLoading(false);
    }
  }, [sampleId]);

  useEffect(() => {
    load();
    apiRequest<UserBrief[]>("/users/brief").then(setUsers).catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!transferOpen) return;
    apiRequest<Paginated<BoxSummary>>("/boxes", {
      params: { search: targetSearch || undefined, page_size: 25 },
    })
      .then((res) =>
        setCandidates(
          res.items.filter((b) => b.status !== "UNAVAILABLE" && b.id !== sample?.box_id)
        )
      )
      .catch(() => {});
  }, [transferOpen, targetSearch, sample?.box_id]);

  if (loading) return <LoadingSpinner label="Loading sample batch..." />;
  if (error || !sample) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || "Sample batch not found."}
      </div>
    );
  }

  const canManage =
    isAdmin ||
    (canWrite &&
      Boolean(
        user &&
          (sample.added_by?.id === user.id ||
            sample.responsible_user?.id === user.id ||
            sample.box_responsible_users.some((u) => u.id === user.id))
      ));

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest(`/samples/${sample.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          serial_from: editForm.serial_from,
          serial_to: editForm.serial_to,
          source_project: editForm.source_project,
          sample_type: editForm.sample_type,
          date_stored: editForm.date_stored,
          responsible_user_id: editForm.responsible_user_id ? Number(editForm.responsible_user_id) : null,
          notes: editForm.notes,
          allow_overlap: editForm.allow_overlap,
        }),
      });
      showToast(`Updated ${sample.batch_code}`);
      setEditOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async () => {
    if (!targetBoxId) return;
    setBusy(true);
    try {
      await apiRequest(`/samples/${sample.id}/transfer`, {
        method: "POST",
        body: JSON.stringify({
          target_box_id: Number(targetBoxId),
          note: transferNote || undefined,
          assign_responsible_to_box: true,
        }),
      });
      showToast(`Transferred ${sample.batch_code}`);
      setTransferOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Transfer failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    setBusy(true);
    try {
      await apiRequest(`/samples/${sample.id}/archive`, { method: "POST" });
      showToast(`Archived ${sample.batch_code}`);
      setArchiveOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Archive failed", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Breadcrumbs
        items={[
          { label: "Samples", to: "/samples" },
          { label: sample.batch_code },
        ]}
      />

      {sample.overlap_warnings.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4.5 w-4.5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Overlapping serial range warning</p>
            <ul className="mt-1 list-disc pl-5 text-xs space-y-0.5">
              {sample.overlap_warnings.map((w) => (
                <li key={w.batch_id}>
                  <Link to={`/samples/${w.batch_id}`} className="font-mono underline font-semibold">
                    {w.batch_code}
                  </Link>{" "}
                  ({w.serial_from}–{w.serial_to}) in <span className="font-mono">{w.box_location_code}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-mono text-2xl font-bold text-slate-900">{sample.batch_code}</h1>
              <SampleStatusBadge status={sample.status} />
              {sample.is_demo && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                  DEMO
                </span>
              )}
            </div>
            <p className="mt-1 text-base text-slate-700">{sample.source_project}</p>
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit
              </button>
              {sample.status === "ACTIVE" && (
                <>
                  <button
                    onClick={() => {
                      setTargetBoxId("");
                      setTransferNote("");
                      setTransferOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800 hover:bg-teal-100"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" /> Transfer Box
                  </button>
                  <button
                    onClick={() => setArchiveOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 hover:bg-rose-100"
                  >
                    <Archive className="h-3.5 w-3.5" /> Archive
                  </button>
                </>
              )}
              {isAdmin && (
                <button
                  onClick={() => setDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
            </div>
          )}
        </div>

        {/* Physical Location Card */}
        <Link
          to={`/boxes/${sample.box_id}`}
          className="mt-5 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white border border-slate-200 text-teal-600">
              <MapPin className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">Current Box Location</p>
              <p className="font-mono text-base font-bold text-slate-900">{sample.box_location_code}</p>
              <p className="text-xs text-slate-600">
                {sample.fridge_name} → Unit {sample.unit_code} → Tray {sample.tray_code} → Box {sample.box_code}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-teal-700">Open Box →</span>
        </Link>

        <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Serial Range</dt>
            <dd className="mt-1 font-mono font-semibold text-slate-900">
              {sample.serial_from} — {sample.serial_to}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Sample Type</dt>
            <dd className="mt-1 text-slate-900">{sample.sample_type || "Not specified"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Date Stored</dt>
            <dd className="mt-1 text-slate-900">{formatDate(sample.date_stored)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Added By (Record Creator)</dt>
            <dd className="mt-1 text-slate-900">{sample.added_by?.full_name || "System"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Batch Responsible User</dt>
            <dd className="mt-1 text-slate-900">{sample.responsible_user?.full_name || "Not specified"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Box Responsible User(s)</dt>
            <dd className="mt-1 text-slate-900">
              {sample.box_responsible_users.map((u) => u.full_name).join(", ") || "Unassigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Created</dt>
            <dd className="mt-1 text-slate-600">{formatDateTime(sample.created_at)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Last Updated</dt>
            <dd className="mt-1 text-slate-600">{formatDateTime(sample.updated_at)}</dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Notes</dt>
            <dd className="mt-1 text-slate-700">{sample.notes || "No notes recorded."}</dd>
          </div>
        </dl>
      </div>

      {/* Edit Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Edit ${sample.batch_code}`}>
        <form onSubmit={handleEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Serial FROM</label>
              <input
                required
                value={editForm.serial_from}
                onChange={(e) => setEditForm({ ...editForm, serial_from: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Serial TO</label>
              <input
                required
                value={editForm.serial_to}
                onChange={(e) => setEditForm({ ...editForm, serial_to: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Source / Project</label>
            <input
              required
              value={editForm.source_project}
              onChange={(e) => setEditForm({ ...editForm, source_project: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sample Type</label>
              <input
                value={editForm.sample_type}
                onChange={(e) => setEditForm({ ...editForm, sample_type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date Stored</label>
              <input
                type="date"
                required
                value={editForm.date_stored}
                onChange={(e) => setEditForm({ ...editForm, date_stored: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Batch Responsible User</label>
            <select
              value={editForm.responsible_user_id}
              onChange={(e) => setEditForm({ ...editForm, responsible_user_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Not specified</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={3}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={editForm.allow_overlap}
              onChange={(e) => setEditForm({ ...editForm, allow_overlap: e.target.checked })}
              className="rounded border-slate-300 text-teal-600"
            />
            Allow overlapping serial range if flagged
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer Sample Batch"
        subtitle={`Move ${sample.batch_code} from ${sample.box_location_code} to another available box.`}
      >
        <div className="space-y-4">
          <input
            type="text"
            value={targetSearch}
            onChange={(e) => setTargetSearch(e.target.value)}
            placeholder="Filter destination Box ID (e.g. F02-A1)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={targetBoxId}
            onChange={(e) => setTargetBoxId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono bg-white"
          >
            <option value="">-- Choose destination box --</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.location_code} [{c.status}] — {c.fridge_name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={transferNote}
            onChange={(e) => setTransferNote(e.target.value)}
            placeholder="Transfer note (optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setTransferOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              disabled={busy || !targetBoxId}
              onClick={handleTransfer}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
            >
              Transfer Batch
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive Sample Batch"
        message={`Archive ${sample.batch_code} from box ${sample.box_location_code}? If this is the last active batch in the box, the box status will automatically recalculate to EMPTY.`}
        confirmLabel="Archive Batch"
        destructive
        loading={busy}
        onConfirm={handleArchive}
        onCancel={() => setArchiveOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete sample batch"
        message={`Permanently delete ${sample.batch_code}? This cannot be undone. Use Archive if the samples were used or discarded; delete only records entered by mistake.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await apiRequest(`/samples/${sample.id}`, { method: "DELETE" });
            showToast(`Deleted ${sample.batch_code}`);
            navigate("/samples", { replace: true });
          } catch (err) {
            showToast(err instanceof Error ? err.message : "Delete failed", "error");
            setDeleteOpen(false);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
