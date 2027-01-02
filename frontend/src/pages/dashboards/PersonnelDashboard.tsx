import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  Package,
  TestTubes,
  PlusCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  MapPin,
} from "lucide-react";
import { apiRequest } from "../../api/client";
import type {
  FridgeStorageMap,
  GlobalSearchResult,
  PersonnelDashboard as PersonnelDashboardData,
  SampleBatch,
  TrayDetail,
  UnitDetail,
} from "../../types";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { DashboardSkeleton } from "../../components/ui/CommonUI";
import { StatCard } from "../../components/ui/StatCard";
import {
  BoxStatusBadge,
  cleanDescription,
  formatRelativeTime,
  humanizeAction,
} from "../../components/ui/StatusBadge";

export function PersonnelDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<PersonnelDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  // Live Storage Locator state
  const [selectedFridgeId, setSelectedFridgeId] = useState<string>("");
  const [fridgeMap, setFridgeMap] = useState<FridgeStorageMap | null>(null);

  // Sample Lookup state
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResult, setLookupResult] = useState<GlobalSearchResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Quick Sample Registration state
  const [qFrom, setQFrom] = useState("");
  const [qTo, setQTo] = useState("");
  const [qSource, setQSource] = useState("");
  const [qType, setQType] = useState("");
  const [qFridgeId, setQFridgeId] = useState("");
  const [qMap, setQMap] = useState<FridgeStorageMap | null>(null);
  const [qUnit, setQUnit] = useState("");
  const [qUnitDetail, setQUnitDetail] = useState<UnitDetail | null>(null);
  const [qTray, setQTray] = useState("");
  const [qTrayDetail, setQTrayDetail] = useState<TrayDetail | null>(null);
  const [qBoxId, setQBoxId] = useState("");
  const [qSaving, setQSaving] = useState(false);
  const [qError, setQError] = useState<string | null>(null);

  const loadDashboard = () => {
    apiRequest<PersonnelDashboardData>("/dashboard/personnel")
      .then((res) => {
        setData(res);
        if (res.fridges.length > 0 && !selectedFridgeId) {
          setSelectedFridgeId(String(res.fridges[0].id));
          setQFridgeId(String(res.fridges[0].id));
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedFridgeId) return;
    apiRequest<FridgeStorageMap>(`/storage/fridges/${selectedFridgeId}`)
      .then(setFridgeMap)
      .catch(() => setFridgeMap(null));
  }, [selectedFridgeId]);

  useEffect(() => {
    if (!qFridgeId) {
      setQMap(null);
      return;
    }
    apiRequest<FridgeStorageMap>(`/storage/fridges/${qFridgeId}`).then(setQMap).catch(() => {});
  }, [qFridgeId]);

  useEffect(() => {
    if (!qFridgeId || !qUnit) {
      setQUnitDetail(null);
      return;
    }
    apiRequest<UnitDetail>(`/storage/fridges/${qFridgeId}/units/${qUnit}`)
      .then(setQUnitDetail)
      .catch(() => {});
  }, [qFridgeId, qUnit]);

  useEffect(() => {
    if (!qFridgeId || !qUnit || !qTray) {
      setQTrayDetail(null);
      return;
    }
    apiRequest<TrayDetail>(`/storage/fridges/${qFridgeId}/units/${qUnit}/trays/${qTray}`)
      .then(setQTrayDetail)
      .catch(() => {});
  }, [qFridgeId, qUnit, qTray]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupQuery.trim();
    if (!q) return;
    setLookupLoading(true);
    try {
      const res = await apiRequest<GlobalSearchResult>("/search", { params: { q, limit: 5 } });
      setLookupResult(res);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setQError(null);
    if (!qBoxId) {
      setQError("Select a destination box first.");
      return;
    }
    setQSaving(true);
    try {
      const created = await apiRequest<SampleBatch>("/samples", {
        method: "POST",
        body: JSON.stringify({
          box_id: Number(qBoxId),
          serial_from: qFrom.trim(),
          serial_to: qTo.trim(),
          source_project: qSource.trim(),
          sample_type: qType.trim() || null,
          date_stored: new Date().toISOString().slice(0, 10),
          responsible_user_id: user?.id ?? null,
          assign_responsible_to_box: true,
        }),
      });
      showToast(`Registered ${created.batch_code} in ${created.box_location_code}`);
      setQFrom("");
      setQTo("");
      setQSource("");
      setQType("");
      setQBoxId("");
      loadDashboard();
      if (selectedFridgeId) {
        apiRequest<FridgeStorageMap>(`/storage/fridges/${selectedFridgeId}`).then(setFridgeMap).catch(() => {});
      }
    } catch (err) {
      setQError(err instanceof Error ? err.message : "Failed to register sample");
    } finally {
      setQSaving(false);
    }
  };

  if (loading || !data) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700">{data.lab_name}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Fast sample lookup, storage locator, and bench registration.
          </p>
        </div>

        <Link
          to="/samples/new"
          className="inline-flex items-center gap-2 rounded-lg bg-[#1a6fd0] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#13549f] shadow-xs"
        >
          <PlusCircle className="h-4 w-4" />
          Quick Register
        </Link>
      </div>

      {/* Key Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <StatCard
          label="Assigned Boxes"
          value={data.assigned_boxes_count}
          icon={<Package className="h-4.5 w-4.5" />}
          accent="teal"
        />
        <StatCard
          label="Occupied Boxes"
          value={data.occupied_boxes_count}
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          accent="emerald"
        />
        <StatCard
          label="Available Boxes"
          value={data.available_boxes_count.toLocaleString()}
          icon={<Package className="h-4.5 w-4.5" />}
          accent="blue"
        />
        <StatCard
          label="Batches Registered"
          value={data.batches_registered_by_me}
          icon={<TestTubes className="h-4.5 w-4.5" />}
          accent="slate"
        />
        <StatCard
          label="Recently Handled"
          value={data.recently_handled_count}
          icon={<Clock className="h-4.5 w-4.5" />}
          accent="slate"
        />
      </div>

      {/* Fast Sample Lookup */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <form onSubmit={handleLookup} className="flex flex-wrap gap-2.5 items-center">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Sample Lookup — enter serial number (e.g. S10025), batch ID, or box ID..."
              className="w-full rounded-lg border border-slate-300 bg-[#F7F9FC] pl-10 pr-3 py-2.5 text-sm focus:bg-white focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="rounded-lg bg-[#0b2a5b] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1e324f] disabled:opacity-60"
          >
            {lookupLoading ? "Looking up..." : "Locate Sample"}
          </button>
        </form>

        {lookupResult && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
            {lookupResult.samples.length === 0 && lookupResult.boxes.length === 0 ? (
              <p className="text-xs text-slate-500">
                No samples or boxes matched &ldquo;{lookupResult.query}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {lookupResult.samples.map((s) => (
                  <Link
                    key={s.id}
                    to={`/boxes/${s.box_id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 hover:border-teal-400 hover:bg-teal-50/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                        <span className="font-mono">{s.box_location_code}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-teal-700">{s.batch_code}</span>
                      </p>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">
                        {s.serial_from}–{s.serial_to} · Resp:{" "}
                        {s.box_responsible_users.map((u) => u.full_name).join(", ") || "Unassigned"}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </Link>
                ))}
                {lookupResult.boxes.slice(0, 2).map((b) => (
                  <Link
                    key={b.id}
                    to={`/boxes/${b.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 hover:border-teal-400"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-slate-900">{b.location_code}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Resp: {b.responsible_users.map((u) => u.full_name).join(", ") || "Unassigned"}
                      </p>
                    </div>
                    <BoxStatusBadge status={b.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Split: Storage Locator (5x5 Grid) + Quick Sample Registration */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <div className="xl:col-span-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">Storage Locator</h2>
              <p className="text-xs text-slate-500">Pick a fridge and click any unit to open trays and boxes.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.fridges.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFridgeId(String(f.id))}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    String(f.id) === selectedFridgeId
                      ? "border-[#1a6fd0] bg-[#1a6fd0] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-teal-400"
                  }`}
                >
                  {f.code}
                </button>
              ))}
            </div>
          </div>

          {fridgeMap && (
            <>
              <div className="grid grid-cols-5 gap-2">
                {fridgeMap.units.map((u) => {
                  const tone =
                    u.occupied_boxes > 0
                      ? "border-emerald-300 bg-emerald-50/80 text-emerald-950 hover:border-emerald-500"
                      : u.reserved_boxes > 0
                      ? "border-blue-300 bg-blue-50/80 text-blue-950 hover:border-blue-500"
                      : u.unavailable_boxes > 0
                      ? "border-red-300 bg-red-50/80 text-red-950 hover:border-red-500"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-teal-400 hover:bg-white";
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => navigate(`/storage/${fridgeMap.fridge_id}/units/${u.code}`)}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${tone}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold">{u.code}</span>
                        <span className="text-[10px] opacity-75 tabular-nums">{u.occupied_trays}/4</span>
                      </div>
                      <p className="text-[10px] mt-1 opacity-80 truncate tabular-nums">
                        {u.occupied_boxes > 0
                          ? `${u.occupied_boxes} occ`
                          : u.reserved_boxes > 0
                          ? `${u.reserved_boxes} res`
                          : u.unavailable_boxes > 0
                          ? `${u.unavailable_boxes} unav`
                          : "Empty"}
                      </p>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex flex-wrap gap-3">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-300" /> Empty</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Occupied</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Reserved</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" /> Unavailable</span>
                </div>
                <Link to={`/storage/${fridgeMap.fridge_id}`} className="font-medium text-teal-700 hover:text-teal-800">
                  Full Explorer →
                </Link>
              </div>
            </>
          )}
        </div>

        {/* Inline Quick Sample Registration */}
        <form
          onSubmit={handleQuickSave}
          className="xl:col-span-2 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-3"
        >
          <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-slate-900">Quick Sample Registration</h2>
            <Link to="/samples/new" className="text-[11px] font-medium text-teal-700 hover:underline">
              Full wizard
            </Link>
          </div>

          {qError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {qError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              value={qFrom}
              onChange={(e) => setQFrom(e.target.value)}
              placeholder="Sample From (e.g. S2001)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
            <input
              required
              value={qTo}
              onChange={(e) => setQTo(e.target.value)}
              placeholder="Sample To (e.g. S2020)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              value={qSource}
              onChange={(e) => setQSource(e.target.value)}
              placeholder="Source / Project"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={qType}
              onChange={(e) => setQType(e.target.value)}
              placeholder="Sample Type"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={qFridgeId}
              onChange={(e) => {
                setQFridgeId(e.target.value);
                setQUnit("");
                setQTray("");
                setQBoxId("");
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
            >
              <option value="">Fridge...</option>
              {data.fridges.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>

            <select
              disabled={!qMap}
              value={qUnit}
              onChange={(e) => {
                setQUnit(e.target.value);
                setQTray("");
                setQBoxId("");
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
            >
              <option value="">Unit...</option>
              {qMap?.units.map((u) => (
                <option key={u.id} value={u.code}>
                  Unit {u.code}
                </option>
              ))}
            </select>

            <select
              disabled={!qUnitDetail}
              value={qTray}
              onChange={(e) => {
                setQTray(e.target.value);
                setQBoxId("");
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
            >
              <option value="">Tray...</option>
              {qUnitDetail?.trays.map((t) => (
                <option key={t.id} value={t.code}>
                  Tray {t.code} ({t.occupied_boxes}/4)
                </option>
              ))}
            </select>

            <select
              disabled={!qTrayDetail}
              value={qBoxId}
              onChange={(e) => setQBoxId(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
            >
              <option value="">Box...</option>
              {qTrayDetail?.boxes
                .filter((b) => b.status !== "UNAVAILABLE")
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    Box {b.code} ({b.status})
                  </option>
                ))}
            </select>
          </div>

          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="submit"
              disabled={qSaving}
              className="w-full rounded-lg bg-[#1a6fd0] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#13549f] disabled:opacity-60"
            >
              {qSaving ? "Saving..." : "Save Sample Batch"}
            </button>
            <p className="text-[11px] text-slate-400 text-center">
              Recorded under <span className="font-medium text-slate-600">{user?.full_name}</span> · Unavailable boxes are hidden.
            </p>
          </div>
        </form>
      </div>

      {/* Bottom Split: Recently Used Boxes + Recent Laboratory Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200/80 bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-[15px] font-semibold text-slate-900">Recently Used Boxes</h2>
            <Link to="/boxes" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              All boxes
            </Link>
          </div>
          {data.recently_used_boxes.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-slate-500">
              Boxes you handle will appear here for quick access.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recently_used_boxes.map((b) => (
                <Link
                  key={b.id}
                  to={`/boxes/${b.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-slate-900">{b.location_code}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {b.active_batch_count} batch{b.active_batch_count === 1 ? "" : "es"} · Resp:{" "}
                      {b.responsible_users.map((u) => u.full_name).join(", ") || "Unassigned"}
                    </p>
                  </div>
                  <BoxStatusBadge status={b.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-[15px] font-semibold text-slate-900">Recent Laboratory Activity</h2>
            <Link to="/my-activity" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              My activity
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {data.recent_activity.map((entry) => (
              <div key={entry.id} className="px-5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">{humanizeAction(entry.action)}</p>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatRelativeTime(entry.created_at)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                  {cleanDescription(entry.description) || entry.entity_label}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {entry.performed_by?.full_name || "System"}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
