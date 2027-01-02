import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ArrowLeft, ArrowRight } from "lucide-react";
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
import { BoxStatusBadge } from "../components/ui/StatusBadge";

const COMMON_TYPES = ["Serum", "Plasma", "Whole blood", "DNA", "RNA", "Tissue"];

// The main button stays at the bottom of the phone screen, above the menu bar.
const actionBar =
  "flex justify-between gap-3 pt-3 border-t border-slate-100 max-sm:sticky max-sm:bottom-16 max-sm:-mx-6 max-sm:px-6 max-sm:pb-3 max-sm:bg-white";

function Chips({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  if (!options.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onPick(value === o ? "" : o)}
          className={`rounded-full border px-3 py-1.5 text-sm ${
            value === o ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 bg-white text-slate-700"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function SampleFormPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, canWrite } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);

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
  const [saved, setSaved] = useState<SampleBatch | null>(null);
  const [recent, setRecent] = useState<SampleBatch[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Fridge[]>("/fridges").then(setFridges).catch(() => {});
    apiRequest<UserBrief[]>("/users/brief").then(setUsers).catch(() => {});
    apiRequest<{ items: SampleBatch[] }>("/samples", { params: { page_size: 30 } })
      .then((page) => setRecent(page.items))
      .catch(() => {});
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

  // Bring the next choice into view as soon as it appears.
  const next = useRef<HTMLDivElement>(null);
  useEffect(() => {
    next.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [unitDetail, trayDetail]);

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
      setError("Fill in both serial numbers and the project.");
      return;
    }
    if (overlaps.length > 0 && !allowOverlap) {
      setError("Overlapping serial range detected. Adjust the range or check the acknowledgment box.");
      return;
    }
    setStep(2);
  };

  const handleSave = async () => {
    if (!selectedBox) return;
    if (selectedBox.status === "UNAVAILABLE") {
      setError(`Box ${selectedBox.location_code} is unavailable. Please choose another box.`);
      return;
    }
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
      setSaved(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register sample batch");
    } finally {
      setSubmitting(false);
    }
  };

  const projects = [...new Set(recent.map((r) => r.source_project))].slice(0, 4);
  const types = [...new Set([...recent.map((r) => r.sample_type ?? ""), ...COMMON_TYPES])].filter(Boolean).slice(0, 6);

  const addMore = () => {
    setSaved(null);
    setSerialFrom("");
    setSerialTo("");
    setAllowOverlap(false);
    setStep(1);
  };

  if (saved) {
    return (
      <div className="mx-auto max-w-sm py-8 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">Samples saved</h1>
        <p className="mt-1 text-sm text-slate-500">Put them in this box:</p>
        <p className="mt-2 font-mono text-2xl font-bold text-slate-900">{saved.box_location_code}</p>
        <p className="mt-1 font-mono text-sm text-slate-600">
          {saved.serial_from} – {saved.serial_to}
        </p>
        <div className="mt-6 space-y-2">
          <button type="button" onClick={addMore} className="w-full rounded-xl bg-teal-600 py-3.5 text-sm font-semibold text-white">
            Add more to this box
          </button>
          <button
            type="button"
            onClick={() => navigate(`/samples/${saved.id}`)}
            className="w-full rounded-xl border border-slate-300 bg-white py-3.5 text-sm font-semibold text-slate-700"
          >
            View this record
          </button>
          <button type="button" onClick={() => navigate("/")} className="w-full py-3 text-sm font-medium text-slate-500">
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Add samples</h1>
        <p className="mt-1 text-sm text-slate-500">
          {step === 1 ? "Step 1 of 2: what are they?" : "Step 2 of 2: where do they go?"}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-1" className="block text-xs font-medium text-slate-700 mb-1.5">First serial number</label>
              <input
                id="add-1"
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
              <label htmlFor="add-2" className="block text-xs font-medium text-slate-700 mb-1.5">Last serial number</label>
              <input
                id="add-2"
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
              <label htmlFor="add-3" className="block text-xs font-medium text-slate-700 mb-1.5">Project</label>
              <input
                id="add-3"
                type="text"
                required
                value={sourceProject}
                onChange={(e) => setSourceProject(e.target.value)}
                placeholder="e.g. ONC-2026 Cohort D"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <Chips options={projects} value={sourceProject} onPick={setSourceProject} />
            </div>
            <div>
              <label htmlFor="add-4" className="block text-xs font-medium text-slate-700 mb-1.5">Sample type (optional)</label>
              <input
                id="add-4"
                type="text"
                value={sampleType}
                onChange={(e) => setSampleType(e.target.value)}
                placeholder="Or type another"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <Chips options={types} value={sampleType} onPick={setSampleType} />
            </div>
          </div>

          <details className="rounded-lg border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">
              More details (date, person, notes)
            </summary>
            <div className="mt-3 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-5" className="block text-xs font-medium text-slate-700 mb-1.5">Date stored</label>
              <input
                id="add-5"
                type="date"
                required
                value={dateStored}
                onChange={(e) => setDateStored(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="add-6" className="block text-xs font-medium text-slate-700 mb-1.5">Who looks after them</label>
              <select
                id="add-6"
                value={responsibleUserId}
                onChange={(e) => setResponsibleUserId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="">Not specified</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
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
            Make this person responsible for the box too
          </label>

          <div>
            <label htmlFor="add-7" className="block text-xs font-medium text-slate-700 mb-1.5">Notes (optional)</label>
            <textarea
                id="add-7"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional storage instructions or remarks..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

            </div>
          </details>

          <div className={actionBar}>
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a6fd0] px-5 py-2 text-sm font-medium text-white hover:bg-[#13549f]"
            >
              Next: pick a box <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Pick a box</h2>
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
                        ? "border-[#1a6fd0] bg-[#1a6fd0] text-white"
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
                    ? "border-[#1a6fd0] bg-[#1a6fd0] text-white font-semibold"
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
            <div ref={trayDetail ? undefined : next}>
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
                          ? "border-[#1a6fd0] bg-[#1a6fd0] text-white"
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
            <div ref={next}>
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
                          ? "border-[#1a6fd0] bg-teal-50"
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

          <div className={actionBar}>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button
              type="button"
              disabled={!selectedBox || submitting}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a6fd0] px-5 py-2 text-sm font-medium text-white hover:bg-[#13549f] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Saving…" : selectedBox ? `Save to ${selectedBox.location_code}` : "Pick a box"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
