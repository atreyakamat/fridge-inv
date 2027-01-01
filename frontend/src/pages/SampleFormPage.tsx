import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Check, CheckCircle2, ArrowLeft, ArrowRight, MapPin } from "lucide-react";
import { apiRequest } from "../api/client";
import type {
  BoxDetail,
  BoxSummary,
  Fridge,
  FridgeStorageMap,
  OverlapWarning,
  SampleBatch,
  TrayDetail,
  UnitDetail,
  UserBrief,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { BoxStatusBadge } from "../components/ui/StatusBadge";

const STEPS = [
  { num: 1, title: "Sample Information" },
  { num: 2, title: "Storage Location" },
  { num: 3, title: "Review & Save" },
];

export function SampleFormPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, canWrite } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [serialFrom, setSerialFrom] = useState("");
  const [serialTo, setSerialTo] = useState("");
  const [sourceProject, setSourceProject] = useState("");
  const [sampleType, setSampleType] = useState("");
  const [dateStored, setDateStored] = useState(new Date().toISOString().slice(0, 10));
  const [responsibleUserId, setResponsibleUserId] = useState<string>(user ? String(user.id) : "");
  const [assignToBox, setAssignToBox] = useState(true);
  const [notes, setNotes] = useState("");

  const [overlaps, setOverlaps] = useState<OverlapWarning[]>([]);
  const [allowOverlap, setAllowOverlap] = useState(false);

  const [fridges, setFridges] = useState<Fridge[]>([]);
  const [users, setUsers] = useState<UserBrief[]>([]);
  const [fridgeId, setFridgeId] = useState<string>("");
  const [fridgeMap, setFridgeMap] = useState<FridgeStorageMap | null>(null);
  const [unitCode, setUnitCode] = useState<string>("");
  const [unitDetail, setUnitDetail] = useState<UnitDetail | null>(null);
  const [trayCode, setTrayCode] = useState<string>("");
  const [trayDetail, setTrayDetail] = useState<TrayDetail | null>(null);
  const [selectedBox, setSelectedBox] = useState<BoxSummary | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Fridge[]>("/fridges").then(setFridges).catch(() => {});
    apiRequest<UserBrief[]>("/users/brief").then(setUsers).catch(() => {});
  }, []);

  useEffect(() => {
    const preBoxId = searchParams.get("box_id");
    if (!preBoxId) return;
    apiRequest<BoxDetail>(`/boxes/${preBoxId}`)
      .then((b) => {
        setFridgeId(String(b.fridge_id));
        setUnitCode(b.unit_code);
        setTrayCode(b.tray_code);
        setSelectedBox(b);
      })
      .catch(() => {});
  }, [searchParams]);

  useEffect(() => {
    if (!fridgeId) {
      setFridgeMap(null);
      return;
    }
    apiRequest<FridgeStorageMap>(`/storage/fridges/${fridgeId}`)
      .then(setFridgeMap)
      .catch(() => setFridgeMap(null));
  }, [fridgeId]);

  useEffect(() => {
    if (!fridgeId || !unitCode) {
      setUnitDetail(null);
      return;
    }
    apiRequest<UnitDetail>(`/storage/fridges/${fridgeId}/units/${unitCode}`)
      .then(setUnitDetail)
      .catch(() => setUnitDetail(null));
  }, [fridgeId, unitCode]);

  useEffect(() => {
    if (!fridgeId || !unitCode || !trayCode) {
      setTrayDetail(null);
      return;
    }
    apiRequest<TrayDetail>(`/storage/fridges/${fridgeId}/units/${unitCode}/trays/${trayCode}`)
      .then(setTrayDetail)
      .catch(() => setTrayDetail(null));
  }, [fridgeId, unitCode, trayCode]);

  useEffect(() => {
    const sf = serialFrom.trim();
    const st = serialTo.trim();
    if (!sf || !st) {
      setOverlaps([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<OverlapWarning[]>("/samples/check-overlap", {
          params: { serial_from: sf, serial_to: st },
        });
        setOverlaps(res);
      } catch {
        setOverlaps([]);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [serialFrom, serialTo]);

  if (!canWrite) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        Your Viewer account has read-only access and cannot register samples.
      </div>
    );
  }

  const goToStep2 = () => {
    setError(null);
    if (!serialFrom.trim() || !serialTo.trim() || !sourceProject.trim() || !dateStored) {
      setError("Please complete Serial From, Serial To, Source / Project, and Date Stored.");
      return;
    }
    if (overlaps.length > 0 && !allowOverlap) {
      setError("Overlapping serial range detected. Adjust the range or check the acknowledgment box.");
      return;
    }
    setStep(2);
  };

  const goToStep3 = () => {
    setError(null);
    if (!selectedBox) {
      setError("Please select a destination box before reviewing.");
      return;
    }
    if (selectedBox.status === "UNAVAILABLE") {
      setError(`Box ${selectedBox.location_code} is unavailable. Please choose another box.`);
      return;
    }
    setStep(3);
  };

  const handleSave = async () => {
    if (!selectedBox) return;
    setError(null);
    setSubmitting(true);
    try {
      const created = await apiRequest<SampleBatch>("/samples", {
        method: "POST",
        body: JSON.stringify({
          box_id: selectedBox.id,
          serial_from: serialFrom.trim(),
          serial_to: serialTo.trim(),
          source_project: sourceProject.trim(),
          sample_type: sampleType.trim() || null,
          date_stored: dateStored,
          responsible_user_id: responsibleUserId ? Number(responsibleUserId) : null,
          assign_responsible_to_box: assignToBox,
          notes: notes.trim() || null,
          allow_overlap: allowOverlap,
        }),
      });
      showToast(`Registered ${created.batch_code} in ${created.box_location_code}`);
      navigate(`/samples/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register sample batch");
    } finally {
      setSubmitting(false);
    }
  };

  const respUser = users.find((u) => String(u.id) === responsibleUserId);

  return (
    <div className="space-y-6 max-w-4xl">
      <Breadcrumbs items={[{ label: "Samples", to: "/samples" }, { label: "Register Sample Batch" }]} />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Register Sample Batch</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your account (<strong className="text-slate-800">{user?.full_name}</strong>) is automatically recorded as{" "}
          <em>Added By</em>.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-3">
        {STEPS.map((s) => {
          const done = step > s.num;
          const active = step === s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) setStep(s.num as 1 | 2 | 3);
              }}
              className={`rounded-xl border p-3.5 text-left transition-colors flex items-center gap-3 ${
                active
                  ? "border-[#0D9488] bg-white shadow-xs"
                  : done
                  ? "border-emerald-200 bg-emerald-50/50 cursor-pointer"
                  : "border-slate-200/80 bg-white/60 text-slate-400 cursor-default"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  active
                    ? "bg-[#0D9488] text-white"
                    : done
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : s.num}
              </span>
              <div className="min-w-0">
                <p className="hidden sm:block text-[11px] font-medium text-slate-500">Step {s.num}</p>
                <p className={`text-[11px] sm:text-xs font-semibold leading-tight sm:truncate ${active ? "text-slate-900" : done ? "text-emerald-900" : "text-slate-500"}`}>
                  {s.title}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
          <h2 className="text-base font-semibold text-slate-900">Step 1 — Sample Information</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Serial Number From *</label>
              <input
                type="text"
                required
                value={serialFrom}
                onChange={(e) => {
                  setSerialFrom(e.target.value);
                  setAllowOverlap(false);
                }}
                placeholder="e.g. S10001 or BIO-A01"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Serial Number To *</label>
              <input
                type="text"
                required
                value={serialTo}
                onChange={(e) => {
                  setSerialTo(e.target.value);
                  setAllowOverlap(false);
                }}
                placeholder="e.g. S10050 or BIO-A25"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          {overlaps.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-2">
              <div className="flex items-start gap-2 text-sm font-medium text-amber-900">
                <AlertTriangle className="h-4.5 w-4.5 text-amber-600 shrink-0 mt-0.5" />
                <span>Potential overlapping serial range detected</span>
              </div>
              <ul className="text-xs text-amber-800 space-y-1 pl-6 list-disc">
                {overlaps.map((o) => (
                  <li key={o.batch_id}>
                    <span className="font-mono font-semibold">{o.batch_code}</span> ({o.serial_from}–{o.serial_to}) in{" "}
                    <span className="font-mono">{o.box_location_code}</span>
                  </li>
                ))}
              </ul>
              <label className="flex items-center gap-2 pt-1 text-xs font-medium text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowOverlap}
                  onChange={(e) => setAllowOverlap(e.target.checked)}
                  className="rounded border-amber-400 text-amber-600"
                />
                Acknowledge overlap and keep both sample records
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Source / Project *</label>
              <input
                type="text"
                required
                value={sourceProject}
                onChange={(e) => setSourceProject(e.target.value)}
                placeholder="e.g. ONC-2026 Cohort D"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Sample Type (optional)</label>
              <input
                type="text"
                value={sampleType}
                onChange={(e) => setSampleType(e.target.value)}
                placeholder="Serum, Plasma, DNA Extract..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Date Stored *</label>
              <input
                type="date"
                required
                value={dateStored}
                onChange={(e) => setDateStored(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Responsible User</label>
              <select
                value={responsibleUserId}
                onChange={(e) => setResponsibleUserId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="">Not specified</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} (@{u.username})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={assignToBox}
              onChange={(e) => setAssignToBox(e.target.checked)}
              className="rounded border-slate-300 text-teal-600"
            />
            Also assign this responsible user to the destination box
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Notes (optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional storage instructions or remarks..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={goToStep2}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-5 py-2 text-sm font-medium text-white hover:bg-[#0F766E]"
            >
              Next: Choose Location <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Step 2 — Storage Location</h2>
            {selectedBox && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-mono font-semibold text-teal-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {selectedBox.location_code}
              </span>
            )}
          </div>

          {/* Fridge selector */}
          <div>
            <p className="text-xs font-medium text-slate-500 mb-2">1. Select Fridge</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {fridges.map((f) => {
                const active = String(f.id) === fridgeId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFridgeId(String(f.id));
                      setUnitCode("");
                      setTrayCode("");
                      setSelectedBox(null);
                    }}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? "border-[#0D9488] bg-[#0D9488] text-white"
                        : "border-slate-200 bg-slate-50/70 text-slate-800 hover:border-teal-400"
                    }`}
                  >
                    <p className="text-sm font-semibold">
                      {f.name} <span className="font-mono text-xs opacity-80">({f.code})</span>
                    </p>
                    <p className={`text-xs mt-0.5 tabular-nums ${active ? "text-teal-100" : "text-slate-500"}`}>
                      {f.stats.empty_boxes} empty · {f.stats.occupied_boxes} occupied
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unit 5x5 grid */}
          {fridgeMap && (
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">2. Select Unit (A1–E5)</p>
              <div className="grid grid-cols-5 gap-1.5 max-w-md">
                {fridgeMap.units.map((u) => {
                  const active = u.code === unitCode;
                  const tone = active
                    ? "border-[#0D9488] bg-[#0D9488] text-white font-semibold"
                    : u.occupied_boxes > 0
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500"
                    : u.reserved_boxes > 0
                    ? "border-blue-300 bg-blue-50 text-blue-900 hover:border-blue-500"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400";
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setUnitCode(u.code);
                        setTrayCode("");
                        setSelectedBox(null);
                      }}
                      className={`rounded-lg border py-2 text-xs font-mono transition-colors ${tone}`}
                    >
                      {u.code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tray buttons */}
          {unitDetail && (
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">3. Select Tray in Unit {unitDetail.code}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg">
                {unitDetail.trays.map((t) => {
                  const active = t.code === trayCode;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTrayCode(t.code);
                        setSelectedBox(null);
                      }}
                      className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "border-[#0D9488] bg-[#0D9488] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-400"
                      }`}
                    >
                      <p className="font-mono text-sm font-semibold">{t.code}</p>
                      <p className={`text-[11px] tabular-nums ${active ? "text-teal-100" : "text-slate-500"}`}>
                        {t.occupied_boxes}/4 boxes occ.
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Box cards */}
          {trayDetail && (
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">4. Select Box in {trayDetail.location_code}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {trayDetail.boxes.map((b) => {
                  const active = selectedBox?.id === b.id;
                  const disabled = b.status === "UNAVAILABLE";
                  return (
                    <button
                      type="button"
                      key={b.id}
                      disabled={disabled}
                      onClick={() => setSelectedBox(b)}
                      className={`text-left rounded-xl border-2 p-3.5 transition-all ${
                        active
                          ? "border-[#0D9488] bg-teal-50"
                          : disabled
                          ? "border-red-200 bg-red-50/50 opacity-60 cursor-not-allowed"
                          : "border-slate-200 bg-white hover:border-teal-400"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-bold text-slate-900">{b.code}</span>
                        <BoxStatusBadge status={b.status} />
                      </div>
                      <p className="mt-2 text-xs text-slate-600 truncate">
                        {b.responsible_users.length > 0
                          ? b.responsible_users.map((u) => u.full_name).join(", ")
                          : "Unassigned"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-between gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button
              type="button"
              disabled={!selectedBox}
              onClick={goToStep3}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-5 py-2 text-sm font-medium text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Review &amp; Save <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 */}
      {step === 3 && selectedBox && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
          <h2 className="text-base font-semibold text-slate-900">Step 3 — Review &amp; Save</h2>

          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white border border-teal-200 text-teal-700">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-teal-800">Destination Storage Location</p>
                <p className="font-mono text-lg font-bold text-slate-900">{selectedBox.location_code}</p>
                <p className="text-xs text-slate-600">
                  {selectedBox.fridge_name} → Unit {selectedBox.unit_code} → Tray {selectedBox.tray_code} → Box{" "}
                  {selectedBox.code}
                </p>
              </div>
            </div>
            <BoxStatusBadge status={selectedBox.status} />
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#F7F9FC] rounded-xl p-5 border border-slate-100">
            <div>
              <dt className="text-xs font-medium text-slate-500">Serial Range</dt>
              <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                {serialFrom} – {serialTo}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Source / Project</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{sourceProject}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Sample Type</dt>
              <dd className="mt-0.5 text-slate-900">{sampleType || "Not specified"}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Date Stored</dt>
              <dd className="mt-0.5 text-slate-900">{dateStored}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Added By</dt>
              <dd className="mt-0.5 text-slate-900">{user?.full_name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Responsible User</dt>
              <dd className="mt-0.5 text-slate-900">
                {respUser ? respUser.full_name : "Not specified"}
                {assignToBox && " (assigned to box)"}
              </dd>
            </div>
            {notes && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Notes</dt>
                <dd className="mt-0.5 text-slate-700">{notes}</dd>
              </div>
            )}
          </dl>

          <div className="flex justify-between gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#0F766E] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Saving..." : "Confirm & Register Sample"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
