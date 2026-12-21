import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Box,
  DoorOpen,
  Grid3X3,
  History,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  RefreshCw,
  Snowflake,
  Users,
  ExternalLink,
} from "lucide-react";
import { apiRequest } from "../api/client";
import type { Box3D, Fridge3D, Unit3D } from "../types";
import { useAuth } from "../context/AuthContext";
import { BoxStatusBadge } from "../components/ui/StatusBadge";
import { EmptyState, LoadingSpinner } from "../components/ui/CommonUI";
import { Freezer3DCanvas } from "../components/3d/Freezer3DCanvas";
import { getUnitStatus } from "../components/3d/utils";

export function StorageExplorer3DPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { canWrite } = useAuth();

  const [fridges, setFridges] = useState<Fridge3D[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFridgeId, setSelectedFridgeId] = useState<number | null>(null);
  const [selectedUnitCode, setSelectedUnitCode] = useState<string | null>(searchParams.get("unit"));
  const [selectedTrayNum, setSelectedTrayNum] = useState<number | null>(null);
  const [selectedBox, setSelectedBox] = useState<Box3D | null>(null);

  const [doorOpen, setDoorOpen] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<Fridge3D[]>("/storage/overview-3d");
      setFridges(list);
      const paramFridge = Number(searchParams.get("fridge"));
      if (paramFridge && list.some((f) => f.id === paramFridge)) {
        setSelectedFridgeId(paramFridge);
      } else if (list.length > 0) {
        setSelectedFridgeId((prev) => (prev && list.some((f) => f.id === prev) ? prev : list[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeFridge = fridges.find((f) => f.id === selectedFridgeId) || fridges[0] || null;
  const activeUnit: Unit3D | null =
    activeFridge && selectedUnitCode
      ? activeFridge.units.find((u) => u.code === selectedUnitCode) || null
      : null;

  const selectFridge = (id: number) => {
    setSelectedFridgeId(id);
    setSelectedUnitCode(null);
    setSelectedTrayNum(null);
    setSelectedBox(null);
    setSearchParams({ fridge: String(id) }, { replace: true });
  };

  const selectUnit = (code: string | null) => {
    setSelectedUnitCode(code);
    setSelectedTrayNum(null);
    setSelectedBox(null);
    if (activeFridge) {
      setSearchParams(
        code ? { fridge: String(activeFridge.id), unit: code } : { fridge: String(activeFridge.id) },
        { replace: true }
      );
    }
  };

  if (loading) return <LoadingSpinner label="Loading 3D laboratory storage..." />;

  if (fridges.length === 0) {
    return (
      <EmptyState
        icon={<Snowflake className="h-5 w-5" />}
        title="No fridges available for 3D exploration"
        description="Register your first fridge in Fridge Management to inspect its 25 units, 100 trays, and 400 boxes in 3D."
        action={
          <Link
            to="/fridges?create=1"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E]"
          >
            <Plus className="h-4 w-4" /> Register Fridge
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + 2D/3D Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <Box className="h-6 w-6 text-[#0D9488]" />
            3D Storage Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Interactive schematic of your laboratory freezers synced live with PostgreSQL occupancy.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={activeFridge ? `/storage/${activeFridge.id}` : "/storage"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Switch to 2D Grid
          </Link>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </button>
        </div>
      </div>

      {/* Main 2-Column Split: Left 40% (Controls + Details) | Right 60% (Interactive 3D Viewport) */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          fullscreen ? "" : "xl:grid-cols-[minmax(340px,2fr)_minmax(0,3fr)]"
        }`}
      >
        {/* LEFT NAVIGATION & SELECTED OBJECT PANEL */}
        {!fullscreen && (
          <div className="space-y-4">
            {/* Fridge Selector */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                1. Select Fridge
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                {fridges.map((f) => {
                  const active = activeFridge?.id === f.id;
                  const pct = f.total_boxes > 0 ? Math.round((f.occupied_boxes / f.total_boxes) * 1000) / 10 : 0;
                  return (
                    <button
                      key={f.id}
                      onClick={() => selectFridge(f.id)}
                      className={`rounded-lg border px-3.5 py-2.5 text-left transition-all flex items-center justify-between gap-2 ${
                        active
                          ? "border-[#0D9488] bg-teal-50/60 ring-1 ring-[#0D9488]/30"
                          : "border-slate-200 bg-white hover:border-teal-300"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {f.name} <span className="font-mono text-xs text-slate-500">({f.code})</span>
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{f.location}</p>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-emerald-700 shrink-0">
                        {f.occupied_boxes}/{f.total_boxes} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Synchronized 2D Mini Navigation (Units -> Trays -> Boxes) */}
            {activeFridge && (
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {activeUnit ? `Unit ${activeUnit.code} — Trays & Boxes` : "2. Select Unit (5×5 Grid)"}
                  </p>
                  {activeUnit && (
                    <button
                      onClick={() => selectUnit(null)}
                      className="text-xs font-medium text-teal-700 hover:underline"
                    >
                      ← All 25 Units
                    </button>
                  )}
                </div>

                {!activeUnit ? (
                  <div className="grid grid-cols-5 gap-1.5">
                    {activeFridge.units.map((u) => {
                      const st = getUnitStatus(u);
                      const cls =
                        st === "OCCUPIED"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500"
                          : st === "RESERVED"
                          ? "border-blue-300 bg-blue-50 text-blue-900 hover:border-blue-500"
                          : st === "UNAVAILABLE"
                          ? "border-red-300 bg-red-50 text-red-900 hover:border-red-500"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-400";
                      return (
                        <button
                          key={u.id}
                          onClick={() => selectUnit(u.code)}
                          className={`rounded-lg border py-2 text-center transition-colors ${cls}`}
                        >
                          <span className="block font-mono text-xs font-bold">{u.code}</span>
                          <span className="block text-[9.5px] opacity-75 tabular-nums">{u.occupied_trays}/4</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((tNum) => {
                      const boxes = activeUnit.boxes
                        .filter((b) => b.tray_number === tNum)
                        .sort((a, b) => a.box_number - b.box_number);
                      const occ = boxes.filter((b) => b.status === "OCCUPIED").length;
                      const isTrayActive = selectedTrayNum === tNum;
                      return (
                        <div
                          key={tNum}
                          className={`rounded-lg border p-2.5 transition-colors ${
                            isTrayActive ? "border-[#0D9488] bg-teal-50/40" : "border-slate-200 bg-slate-50/50"
                          }`}
                        >
                          <button
                            onClick={() => {
                              setSelectedTrayNum(tNum);
                              setSelectedBox(null);
                            }}
                            className="w-full flex items-center justify-between text-xs font-semibold text-slate-800 mb-2"
                          >
                            <span className="font-mono">Tray T{tNum}</span>
                            <span className="text-[11px] font-normal text-slate-500 tabular-nums">{occ}/4 occupied</span>
                          </button>
                          <div className="grid grid-cols-4 gap-1.5">
                            {boxes.map((b) => {
                              const isSel = selectedBox?.id === b.id;
                              const bCls = isSel
                                ? "border-[#0D9488] bg-[#0D9488] text-white"
                                : b.status === "OCCUPIED"
                                ? "border-emerald-300 bg-emerald-100 text-emerald-900"
                                : b.status === "RESERVED"
                                ? "border-blue-300 bg-blue-100 text-blue-900"
                                : b.status === "UNAVAILABLE"
                                ? "border-red-300 bg-red-100 text-red-900"
                                : "border-slate-200 bg-white text-slate-600";
                              return (
                                <button
                                  key={b.id}
                                  onClick={() => {
                                    setSelectedTrayNum(tNum);
                                    setSelectedBox(b);
                                  }}
                                  className={`rounded border py-1.5 text-[11px] font-mono font-bold transition-colors ${bCls}`}
                                >
                                  {b.code}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Selected Object Information Panel */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Selected Object
              </p>

              {selectedBox && activeFridge && activeUnit ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-mono text-lg font-bold text-slate-900">{selectedBox.location_code}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {activeFridge.name} · Unit {activeUnit.code} · Tray {selectedBox.tray_code} · Box{" "}
                        {selectedBox.code}
                      </p>
                    </div>
                    <BoxStatusBadge status={selectedBox.status} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-[#F7F9FC] border border-slate-100 p-3">
                      <span className="text-slate-500 block">Sample Batches</span>
                      <span className="text-lg font-semibold text-slate-900 tabular-nums">
                        {selectedBox.active_batch_count}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#F7F9FC] border border-slate-100 p-3">
                      <span className="text-slate-500 flex items-center gap-1">
                        <Users className="h-3 w-3" /> Responsible
                      </span>
                      <span className="text-xs font-semibold text-slate-900 mt-1 block truncate">
                        {selectedBox.owners.length > 0 ? selectedBox.owners.join(", ") : "Unassigned"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      to={`/boxes/${selectedBox.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#142338] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1e324f]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View Box Details
                    </Link>
                    {canWrite && selectedBox.status !== "UNAVAILABLE" && (
                      <Link
                        to={`/samples/new?box_id=${selectedBox.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F766E]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Register Samples
                      </Link>
                    )}
                    <Link
                      to={`/boxes/${selectedBox.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <History className="h-3.5 w-3.5" /> Activity History
                    </Link>
                  </div>
                </div>
              ) : activeUnit && activeFridge ? (
                <div className="space-y-3 text-xs">
                  <h2 className="font-mono text-base font-bold text-slate-900">
                    {activeFridge.code} — Unit {activeUnit.code}
                  </h2>
                  <p className="text-slate-600">
                    {activeUnit.occupied_trays}/4 trays occupied · {activeUnit.occupied_boxes} occupied ·{" "}
                    {activeUnit.empty_boxes} empty · {activeUnit.reserved_boxes} reserved ·{" "}
                    {activeUnit.unavailable_boxes} unavailable boxes.
                  </p>
                  <p className="text-slate-500">
                    Click any tray (T1–T4) or sample box in the 3D rack to inspect its details.
                  </p>
                  <Link
                    to={`/storage/${activeFridge.id}/units/${activeUnit.code}`}
                    className="inline-flex items-center gap-1.5 text-teal-700 font-semibold hover:underline"
                  >
                    Open 2D Unit View →
                  </Link>
                </div>
              ) : activeFridge ? (
                <div className="space-y-2 text-xs">
                  <h2 className="text-base font-bold text-slate-900">
                    {activeFridge.name} <span className="font-mono text-slate-500">({activeFridge.code})</span>
                  </h2>
                  <p className="text-slate-600">{activeFridge.location}</p>
                  <p className="text-slate-500">
                    Click any of the 25 units (A1–E5) in 3D or on the grid above to slide out its 4 trays and 16 boxes.
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* RIGHT LARGE INTERACTIVE 3D VIEWPORT */}
        <div
          className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] overflow-hidden flex flex-col ${
            fullscreen ? "h-[82vh]" : "h-[600px] xl:h-[740px]"
          }`}
        >
          {/* 3D Viewport Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200/80 bg-white">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <button
                onClick={() => selectUnit(null)}
                className={`hover:text-teal-700 ${!activeUnit ? "font-bold text-slate-900" : ""}`}
              >
                {activeFridge?.name}
              </button>
              {activeUnit && (
                <>
                  <span className="text-slate-300">/</span>
                  <button
                    onClick={() => {
                      setSelectedTrayNum(null);
                      setSelectedBox(null);
                    }}
                    className={`font-mono hover:text-teal-700 ${!selectedTrayNum ? "font-bold text-slate-900" : ""}`}
                  >
                    Unit {activeUnit.code}
                  </button>
                </>
              )}
              {selectedTrayNum && (
                <>
                  <span className="text-slate-300">/</span>
                  <span className="font-mono font-bold text-teal-700">Tray T{selectedTrayNum}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {!activeUnit && (
                <button
                  onClick={() => setDoorOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  {doorOpen ? "Close Door" : "Open Door"}
                </button>
              )}
              <button
                onClick={() => setResetSignal((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                onClick={() => setFullscreen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title={fullscreen ? "Exit fullscreen" : "Expand viewport"}
              >
                {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            <Freezer3DCanvas
              fridge={activeFridge}
              selectedUnitCode={selectedUnitCode}
              selectedTrayNumber={selectedTrayNum}
              selectedBoxCode={selectedBox?.location_code || null}
              doorOpen={doorOpen}
              resetSignal={resetSignal}
              onSelectUnit={(code) => selectUnit(code)}
              onSelectTray={(tNum) => {
                setSelectedTrayNum(tNum);
                setSelectedBox(null);
              }}
              onSelectBox={(b) => {
                setSelectedTrayNum(b.tray_number);
                setSelectedBox(b);
              }}
            />
          </div>

          {/* Legend bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-200/80 bg-slate-50/70 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Empty
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Occupied
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Reserved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Unavailable
              </span>
            </div>
            <span className="text-slate-400">Drag to orbit · Scroll to zoom · Right-drag to pan</span>
          </div>
        </div>
      </div>
    </div>
  );
}
