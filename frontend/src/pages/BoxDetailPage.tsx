import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Printer,
  Edit2,
  Users,
  Bookmark,
  BookmarkX,
  Ban,
  RotateCcw,
  ArrowRightLeft,
  Plus,
  History,
  TestTubes,
  Info,
  Archive,
} from "lucide-react";
import { apiRequest } from "../api/client";
import type { ActivityLog, BoxDetail, BoxSummary, Paginated, UserBrief } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { DashboardSkeleton } from "../components/ui/CommonUI";
import {
  BoxStatusBadge,
  SampleStatusBadge,
  cleanDescription,
  formatDate,
  formatDateTime,
  humanizeAction,
} from "../components/ui/StatusBadge";
import { Modal } from "../components/ui/Modal";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { BoxLabelModal } from "../components/ui/BoxLabelModal";

type BoxTab = "batches" | "info" | "activity";

export function BoxDetailPage() {
  const { boxId } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, canWrite } = useAuth();
  const { showToast } = useToast();

  const [box, setBox] = useState<BoxDetail | null>(null);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [allUsers, setAllUsers] = useState<UserBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BoxTab>("batches");

  // Modals
  const [labelOpen, setLabelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [notesInput, setNotesInput] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [confirmAssignOpen, setConfirmAssignOpen] = useState(false);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveNote, setReserveNote] = useState("");
  const [statusModal, setStatusModal] = useState<"release" | "unavailable" | "restore" | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTargetSearch, setMoveTargetSearch] = useState("");
  const [moveCandidates, setMoveCandidates] = useState<BoxSummary[]>([]);
  const [moveTargetId, setMoveTargetId] = useState<string>("");
  const [moveNote, setMoveNote] = useState("");
  const [confirmMoveOpen, setConfirmMoveOpen] = useState(false);
  const [archiveBatchId, setArchiveBatchId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!boxId) return;
    setLoading(true);
    try {
      const [detail, acts] = await Promise.all([
        apiRequest<BoxDetail>(`/boxes/${boxId}`),
        apiRequest<ActivityLog[]>(`/boxes/${boxId}/activity`),
      ]);
      setBox(detail);
      setActivity(acts);
      setNotesInput(detail.notes || "");
      setSelectedUserIds(detail.responsible_users.map((u) => u.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load box");
    } finally {
      setLoading(false);
    }
  }, [boxId]);

  useEffect(() => {
    load();
    apiRequest<UserBrief[]>("/users/brief").then(setAllUsers).catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!moveOpen) return;
    apiRequest<Paginated<BoxSummary>>("/boxes", {
      params: { search: moveTargetSearch || undefined, status: "EMPTY", page_size: 20 },
    })
      .then((res) => setMoveCandidates(res.items.filter((b) => String(b.id) !== boxId)))
      .catch(() => {});
  }, [moveOpen, moveTargetSearch, boxId]);

  if (loading) return <DashboardSkeleton />;
  if (error || !box) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error || "Box not found."}
      </div>
    );
  }

  const isAssigned = Boolean(user && box.responsible_users.some((u) => u.id === user.id));
  const isUnassignedEmpty = box.status === "EMPTY" && box.responsible_users.length === 0;
  const canManage = isAdmin || (canWrite && isAssigned);
  const canAssignOrReserve = isAdmin || (canWrite && (isAssigned || isUnassignedEmpty));

  const runAction = async (fn: () => Promise<unknown>, successMsg: string, onDone?: () => void) => {
    setBusy(true);
    try {
      await fn();
      showToast(successMsg);
      onDone?.();
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleUserId = (uid: number) => {
    setSelectedUserIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  const selectedTargetBox = moveCandidates.find((c) => String(c.id) === moveTargetId);

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Storage Explorer", to: "/storage" },
          { label: box.fridge_name, to: `/storage/${box.fridge_id}` },
          { label: `Unit ${box.unit_code}`, to: `/storage/${box.fridge_id}/units/${box.unit_code}` },
          { label: `Tray ${box.tray_code}`, to: `/storage/${box.fridge_id}/units/${box.unit_code}/trays/${box.tray_code}` },
          { label: box.location_code },
        ]}
      />

      {/* Premium Header Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900">
                {box.location_code}
              </h1>
              <BoxStatusBadge status={box.status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {box.fridge_name} ({box.fridge_code}) · Unit {box.unit_code} · Tray {box.tray_code} · Box {box.code}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit
              </button>
            )}
            {canManage && box.active_batch_count > 0 && (
              <button
                onClick={() => {
                  setMoveTargetSearch("");
                  setMoveTargetId("");
                  setMoveNote("");
                  setMoveOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" /> Move
              </button>
            )}
            <button
              onClick={() => setLabelOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print Label
            </button>
            {canWrite && box.status !== "UNAVAILABLE" && (
              <Link
                to={`/samples/new?box_id=${box.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F766E]"
              >
                <Plus className="h-3.5 w-3.5" /> Register Samples
              </Link>
            )}
          </div>
        </div>

        {/* Status + Responsible Users Row */}
        <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Box Status Summary */}
          <div className="rounded-lg border border-slate-100 bg-[#F7F9FC] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Box Status</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-2xl font-semibold text-slate-900 tabular-nums">
                {box.active_batch_count}
              </span>
              <BoxStatusBadge status={box.status} />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Active sample batch{box.active_batch_count === 1 ? "" : "es"} stored
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {canAssignOrReserve && box.status === "EMPTY" && (
                <button
                  onClick={() => {
                    setSelectedUserIds(user ? [user.id] : []);
                    setReserveNote("");
                    setReserveOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                >
                  <Bookmark className="h-3 w-3" /> Reserve
                </button>
              )}
              {canManage && box.status === "RESERVED" && (
                <button
                  onClick={() => {
                    setStatusNote("");
                    setStatusModal("release");
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <BookmarkX className="h-3 w-3" /> Release
                </button>
              )}
              {canAssignOrReserve && (box.status === "EMPTY" || box.status === "RESERVED") && (
                <button
                  onClick={() => {
                    setStatusNote("");
                    setStatusModal("unavailable");
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                >
                  <Ban className="h-3 w-3" /> Unavailable
                </button>
              )}
              {canWrite && box.status === "UNAVAILABLE" && (
                <button
                  onClick={() => {
                    setStatusNote("");
                    setStatusModal("restore");
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <RotateCcw className="h-3 w-3" /> Restore
                </button>
              )}
            </div>
          </div>

          {/* Responsible Users */}
          <div className="lg:col-span-2 rounded-lg border border-slate-100 bg-[#F7F9FC] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Responsible User(s)
                </p>
                {canAssignOrReserve && (
                  <button
                    onClick={() => {
                      setSelectedUserIds(box.responsible_users.map((u) => u.id));
                      setAssignOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                  >
                    <Users className="h-3.5 w-3.5" /> Reassign
                  </button>
                )}
              </div>

              {box.responsible_users.length === 0 ? (
                <p className="mt-2.5 text-sm text-slate-500 italic">No user currently assigned to this box.</p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {box.responsible_users.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center gap-2.5"
                    >
                      <span className="h-7 w-7 rounded-full bg-[#142338]/10 text-[#142338] flex items-center justify-center text-[11px] font-semibold">
                        {u.full_name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-slate-900 leading-tight">{u.full_name}</p>
                        <p className="font-mono text-[11px] text-slate-500 leading-tight">@{u.username}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-3">
              Separate from sample batch creator (<em>Added By</em>), tracked per batch below.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="flex items-center gap-1 px-4 pt-3 border-b border-slate-200/80 bg-slate-50/50 overflow-x-auto">
          {[
            { id: "batches" as BoxTab, label: `Sample Batches (${box.sample_batches.length})`, icon: TestTubes },
            { id: "info" as BoxTab, label: "Box Information", icon: Info },
            { id: "activity" as BoxTab, label: `Activity History (${activity.length})`, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? "border-[#0D9488] text-teal-800 bg-white rounded-t-lg"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Sample Batches */}
        {activeTab === "batches" && (
          <div>
            {box.sample_batches.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-800">No sample batches in this box</p>
                <p className="text-xs text-slate-500 mt-1">
                  This box is currently {box.status.toLowerCase()}.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50/60 text-left text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Sample From</th>
                      <th className="px-4 py-3">Sample To</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Sample Type</th>
                      <th className="px-4 py-3">Date Stored</th>
                      <th className="px-4 py-3">Added By</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {box.sample_batches.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {b.serial_from}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {b.serial_to}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/samples/${b.id}`}
                            className="font-medium text-slate-900 hover:text-teal-700"
                          >
                            {b.source_project}
                          </Link>
                          <span className="block font-mono text-[11px] text-slate-400">{b.batch_code}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{b.sample_type || "—"}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatDate(b.date_stored)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                          {b.added_by?.full_name || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 max-w-[180px] truncate">
                          {cleanDescription(b.notes) || "—"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <SampleStatusBadge status={b.status} />
                            <Link
                              to={`/samples/${b.id}`}
                              className="text-xs font-medium text-teal-700 hover:text-teal-800"
                            >
                              View
                            </Link>
                            {canManage && b.status === "ACTIVE" && (
                              <button
                                onClick={() => setArchiveBatchId(b.id)}
                                title="Archive batch"
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Box Information */}
        {activeTab === "info" && (
          <div className="p-6">
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500">Fridge</dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {box.fridge_name} <span className="font-mono text-xs text-slate-500">({box.fridge_code})</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Unit</dt>
                <dd className="mt-1 font-mono font-medium text-slate-900">{box.unit_code}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Tray</dt>
                <dd className="mt-1 font-mono font-medium text-slate-900">{box.tray_code}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Box Number</dt>
                <dd className="mt-1 font-mono font-medium text-slate-900">
                  {box.code} (#{box.box_number})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Created By</dt>
                <dd className="mt-1 text-slate-900">
                  {box.created_by ? `${box.created_by.full_name} (@${box.created_by.username})` : "System"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Created Date</dt>
                <dd className="mt-1 text-slate-900">{formatDateTime(box.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Last Updated</dt>
                <dd className="mt-1 text-slate-900">{formatDateTime(box.updated_at)}</dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs font-medium text-slate-500">Notes</dt>
                <dd className="mt-1 rounded-lg bg-[#F7F9FC] border border-slate-100 p-3.5 text-slate-700">
                  {cleanDescription(box.notes) || "No notes recorded for this box."}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {/* Tab 3: Activity History */}
        {activeTab === "activity" && (
          <div>
            {activity.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-slate-500">
                No activity recorded for this box yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {activity.map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{humanizeAction(entry.action)}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {cleanDescription(entry.description)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        By {entry.performed_by?.full_name || "System"}
                      </p>
                    </div>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {formatDateTime(entry.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Print Label Modal */}
      <BoxLabelModal open={labelOpen} onClose={() => setLabelOpen(false)} box={box} />

      {/* Edit Notes Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Box Notes" subtitle={box.location_code}>
        <div className="space-y-4">
          <textarea
            rows={4}
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="Add notes about storage conditions, box contents, or labeling..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={() =>
                runAction(
                  () => apiRequest(`/boxes/${box.id}`, { method: "PATCH", body: JSON.stringify({ notes: notesInput }) }),
                  "Box notes updated",
                  () => setEditOpen(false)
                )
              }
              className="rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E] disabled:opacity-60"
            >
              Save Notes
            </button>
          </div>
        </div>
      </Modal>

      {/* Assign Responsible Users Modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Reassign Responsible User(s)"
        subtitle={`Box ${box.location_code}`}
      >
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {allUsers.map((u) => (
            <label
              key={u.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50"
            >
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selectedUserIds.includes(u.id)}
                  onChange={() => toggleUserId(u.id)}
                  className="rounded border-slate-300 text-teal-600"
                />
                <span className="font-medium text-slate-900">{u.full_name}</span>
                <span className="font-mono text-xs text-slate-500">@{u.username}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={() => setAssignOpen(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              setAssignOpen(false);
              setConfirmAssignOpen(true);
            }}
            className="rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E]"
          >
            Review Assignment
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmAssignOpen}
        title="Confirm Responsible User Change"
        message={`Update responsible user(s) on box ${box.location_code}? This change will be recorded in the audit log.`}
        confirmLabel="Confirm Change"
        loading={busy}
        onConfirm={() =>
          runAction(
            () =>
              apiRequest(`/boxes/${box.id}/responsible-users`, {
                method: "PUT",
                body: JSON.stringify({ user_ids: selectedUserIds }),
              }),
            "Responsible users updated",
            () => setConfirmAssignOpen(false)
          )
        }
        onCancel={() => setConfirmAssignOpen(false)}
      />

      {/* Reserve Modal */}
      <Modal
        open={reserveOpen}
        onClose={() => setReserveOpen(false)}
        title="Reserve Box"
        subtitle={`Set aside ${box.location_code} for upcoming sample storage.`}
      >
        <div className="space-y-4">
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {allUsers.map((u) => (
              <label key={u.id} className="flex items-center gap-2 text-sm px-2 py-1 rounded hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={selectedUserIds.includes(u.id)}
                  onChange={() => toggleUserId(u.id)}
                  className="rounded border-slate-300 text-teal-600"
                />
                <span>{u.full_name}</span>
              </label>
            ))}
          </div>
          <textarea
            rows={2}
            value={reserveNote}
            onChange={(e) => setReserveNote(e.target.value)}
            placeholder="Reservation note (optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setReserveOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={() =>
                runAction(
                  () =>
                    apiRequest(`/boxes/${box.id}/reserve`, {
                      method: "POST",
                      body: JSON.stringify({ user_ids: selectedUserIds, notes: reserveNote || undefined }),
                    }),
                  `Reserved ${box.location_code}`,
                  () => setReserveOpen(false)
                )
              }
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              Confirm Reservation
            </button>
          </div>
        </div>
      </Modal>

      {/* Release / Unavailable / Restore Modal */}
      <Modal
        open={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title={
          statusModal === "release"
            ? "Release Reserved Box"
            : statusModal === "unavailable"
            ? "Mark Box Unavailable"
            : "Restore Box to Service"
        }
        subtitle={box.location_code}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {statusModal === "release" && "Clear the reservation and return this box to Empty status."}
            {statusModal === "unavailable" && "Prevent samples from being stored here until restored."}
            {statusModal === "restore" && "Return this box to Empty status so it can be used again."}
          </p>
          <textarea
            rows={2}
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            placeholder="Reason / note (optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setStatusModal(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={() => {
                if (!statusModal) return;
                runAction(
                  () =>
                    apiRequest(`/boxes/${box.id}/${statusModal}`, {
                      method: "POST",
                      body: JSON.stringify({ notes: statusNote || undefined }),
                    }),
                  `Updated ${box.location_code} status`,
                  () => setStatusModal(null)
                );
              }}
              className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                statusModal === "unavailable"
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-[#0D9488] hover:bg-[#0F766E]"
              }`}
            >
              Confirm
            </button>
          </div>
        </div>
      </Modal>

      {/* Move Box Contents Modal */}
      <Modal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title="Move Box Contents"
        subtitle={`Transfer all ${box.active_batch_count} active sample batch(es) from ${box.location_code}.`}
      >
        <div className="space-y-4">
          <input
            type="text"
            value={moveTargetSearch}
            onChange={(e) => setMoveTargetSearch(e.target.value)}
            placeholder="Search empty destination Box ID..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={moveTargetId}
            onChange={(e) => setMoveTargetId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono bg-white"
          >
            <option value="">-- Choose an empty box --</option>
            {moveCandidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.location_code} ({c.fridge_name})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={moveNote}
            onChange={(e) => setMoveNote(e.target.value)}
            placeholder="Transfer note (optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setMoveOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              disabled={!moveTargetId}
              onClick={() => {
                setMoveOpen(false);
                setConfirmMoveOpen(true);
              }}
              className="rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Continue
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmMoveOpen}
        title="Confirm Sample Transfer"
        message={`Move all ${box.active_batch_count} active sample batch(es) from ${box.location_code} to ${
          selectedTargetBox?.location_code || "the selected box"
        }?`}
        confirmLabel="Move Contents"
        loading={busy}
        onConfirm={() =>
          runAction(
            async () => {
              const target = await apiRequest<BoxDetail>(`/boxes/${box.id}/move-contents`, {
                method: "POST",
                body: JSON.stringify({
                  target_box_id: Number(moveTargetId),
                  copy_responsibilities: true,
                  release_source_responsibilities: true,
                  note: moveNote || undefined,
                }),
              });
              navigate(`/boxes/${target.id}`);
            },
            "Box contents moved successfully",
            () => setConfirmMoveOpen(false)
          )
        }
        onCancel={() => setConfirmMoveOpen(false)}
      />

      <ConfirmDialog
        open={archiveBatchId !== null}
        title="Archive Sample Batch"
        message="Archive this sample batch? If it is the last active batch in this box, the box status will automatically recalculate to Empty."
        confirmLabel="Archive Batch"
        destructive
        loading={busy}
        onConfirm={() => {
          if (archiveBatchId === null) return;
          runAction(
            () => apiRequest(`/samples/${archiveBatchId}/archive`, { method: "POST" }),
            "Sample batch archived",
            () => setArchiveBatchId(null)
          );
        }}
        onCancel={() => setArchiveBatchId(null)}
      />
    </div>
  );
}
