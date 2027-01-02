import { useState } from "react";
import { Link } from "react-router-dom";
import { Lock, X } from "lucide-react";
import { apiRequest } from "../../api/client";
import type { BoxDetail, SampleBatchInBox } from "../../types";

interface Props {
  box: BoxDetail;
  userId: number;
  isAdmin: boolean;
  canWrite: boolean;
  mine: boolean;
  onClose: () => void;
  onTaken: (batch: SampleBatchInBox) => void;
  /** Lets the 3D view lift a tube while a sample is on its way out. */
  onTaking?: (busy: boolean) => void;
}

/** The inside of an opened box: what is in it, and what you may take out. */
export function BoxPanel({ box, userId, isAdmin, canWrite, mine, onClose, onTaken, onTaking }: Props) {
  const [confirming, setConfirming] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const samples = box.sample_batches.filter((s) => s.status === "ACTIVE");
  const owners = box.responsibilities.map((r) => r.user.full_name).join(", ");

  // Mirrors lv.can_manage_sample in the database, which enforces it.
  const canTake = (s: SampleBatchInBox) =>
    canWrite && (isAdmin || mine || s.added_by?.id === userId || s.responsible_user?.id === userId);

  const takeOut = async (s: SampleBatchInBox) => {
    setError("");
    setConfirming(null);
    setLeaving(s.id);
    onTaking?.(true);
    try {
      await apiRequest(`/samples/${s.id}/archive`, { method: "POST" });
      await new Promise((done) => setTimeout(done, 300)); // let the row finish sliding out
      onTaken(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not take the sample out");
    }
    setLeaving(null);
    onTaking?.(false);
  };

  return (
    <div className="border-t border-slate-200 bg-slate-50 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Box {box.location_code}</h3>
          <p className="text-xs text-slate-500">
            {mine ? "Your box" : owners ? `Looked after by ${owners}` : "No one assigned yet"}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close box" className="rounded-lg p-2 text-slate-500">
          <X className="h-4 w-4" />
        </button>
      </div>

      {samples.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">
          {box.status === "UNAVAILABLE" ? "This box is out of service." : "This box is empty."}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {samples.map((s) => (
            <li
              key={s.id}
              className={`rounded-lg border border-slate-200 bg-white p-2.5 transition-all duration-300 motion-reduce:transition-none ${
                leaving === s.id ? "translate-x-8 opacity-0" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {s.serial_from} to {s.serial_to}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {s.source_project}
                    {s.added_by ? `, added by ${s.added_by.full_name}` : ""}
                  </p>
                </div>
                {canTake(s) ? (
                  <button
                    type="button"
                    disabled={leaving !== null}
                    onClick={() => setConfirming(s.id)}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700"
                  >
                    Take out
                  </button>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-500">
                    <Lock className="h-3.5 w-3.5" /> View only
                  </span>
                )}
              </div>
              {confirming === s.id && (
                <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2">
                  <p className="mr-auto text-xs text-slate-600">It moves to the archive. This can't be undone here.</p>
                  <button type="button" onClick={() => setConfirming(null)} className="rounded-lg px-3 py-1.5 text-sm text-slate-600">
                    Keep
                  </button>
                  <button type="button" onClick={() => takeOut(s)} className="rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-medium text-white">
                    Confirm
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      <div className="mt-3 flex gap-4 text-sm font-medium text-teal-700">
        {canWrite && box.status !== "UNAVAILABLE" && <Link to={`/samples/new?box_id=${box.id}`}>Add samples</Link>}
        <Link to={`/boxes/${box.id}`}>Box details</Link>
      </div>
    </div>
  );
}
