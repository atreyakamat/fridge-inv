import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Box, Snowflake } from "lucide-react";
import { apiRequest } from "../api/client";
import type { Fridge, FridgeStorageMap, UnitCard } from "../types";
import { EmptyState, LoadingSpinner } from "../components/ui/CommonUI";

function unitTileColors(u: UnitCard): { box: string; title: string } {
  if (u.occupied_boxes > 0) {
    return {
      box: "border-emerald-300 bg-emerald-50/75 hover:border-emerald-500 hover:bg-emerald-50",
      title: "text-emerald-950",
    };
  }
  if (u.reserved_boxes > 0) {
    return {
      box: "border-blue-300 bg-blue-50/75 hover:border-blue-500 hover:bg-blue-50",
      title: "text-blue-950",
    };
  }
  if (u.unavailable_boxes > 0) {
    return {
      box: "border-red-300 bg-red-50/70 hover:border-red-500 hover:bg-red-50",
      title: "text-red-950",
    };
  }
  return {
    box: "border-slate-200 bg-slate-50/60 hover:border-teal-400 hover:bg-white",
    title: "text-slate-700",
  };
}

export function StorageExplorerPage() {
  const { fridgeId } = useParams();
  const navigate = useNavigate();

  const [fridges, setFridges] = useState<Fridge[]>([]);
  const [selectedId, setSelectedId] = useState<string>(fridgeId || "");
  const [mapData, setMapData] = useState<FridgeStorageMap | null>(null);
  const [loadingFridges, setLoadingFridges] = useState(true);
  const [loadingMap, setLoadingMap] = useState(false);

  useEffect(() => {
    apiRequest<Fridge[]>("/fridges")
      .then((list) => {
        setFridges(list);
        if (!fridgeId && list.length > 0) {
          setSelectedId(String(list[0].id));
          navigate(`/storage/${list[0].id}`, { replace: true });
        }
      })
      .finally(() => setLoadingFridges(false));
  }, [fridgeId, navigate]);

  useEffect(() => {
    if (fridgeId) setSelectedId(fridgeId);
  }, [fridgeId]);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingMap(true);
    apiRequest<FridgeStorageMap>(`/storage/fridges/${selectedId}`)
      .then(setMapData)
      .catch(() => setMapData(null))
      .finally(() => setLoadingMap(false));
  }, [selectedId]);

  if (loadingFridges) return <LoadingSpinner label="Loading fridges..." />;

  if (fridges.length === 0) {
    return (
      <EmptyState
        icon={<Snowflake className="h-5 w-5" />}
        title="No fridges yet"
        description="Add a fridge first to view its 5×5 shelf layout."
      />
    );
  }

  const rows = ["A", "B", "C", "D", "E"];
  const cols = [1, 2, 3, 4, 5];
  const unitByCode = new Map(mapData?.units.map((u) => [u.code, u]) || []);

  return (
    <div className="space-y-6">
      {/* Clear heading + 4-step guide */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Storage Explorer</h1>
          <p className="mt-1 text-sm text-slate-500">
            <span className="font-medium text-teal-700">1. Fridge</span>
            {" → "}
            <span className="font-medium text-slate-800">2. Unit (A1–E5)</span>
            {" → 3. Tray (T1–T4) → 4. Box (B1–B4)"}
          </p>
        </div>

        <Link
          to={selectedId ? `/storage-3d?fridge=${selectedId}` : "/storage-3d"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b2a5b] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e324f]"
        >
          <Box className="h-3.5 w-3.5 text-teal-400" />
          Open 3D Explorer
        </Link>
      </div>

      {/* Visual Fridge Selection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {fridges.map((f) => {
          const active = String(f.id) === selectedId;
          return (
            <button
              key={f.id}
              onClick={() => navigate(`/storage/${f.id}`)}
              className={`rounded-xl border p-4 text-left transition-all ${
                active
                  ? "border-[#1a6fd0] bg-white ring-2 ring-[#1a6fd0]/15 shadow-xs"
                  : "border-slate-200/80 bg-white hover:border-teal-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {f.name}{" "}
                    <span className="font-mono text-xs font-medium text-slate-500">({f.code})</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{f.location}</p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                    f.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  {f.status === "ACTIVE" ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${f.stats.occupancy_percentage}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                  {f.stats.occupied_boxes}/{f.stats.total_boxes} ({f.stats.occupancy_percentage}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {loadingMap || !mapData ? (
        <LoadingSpinner label="Opening fridge layout..." />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs">
          {/* Top summary bar inside the fridge frame */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {mapData.fridge_name} <span className="font-mono text-sm font-normal text-slate-500">({mapData.fridge_code})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Click any unit below to open its 4 trays.</p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100" />
                Empty ({mapData.empty_boxes})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-emerald-400 bg-emerald-100" />
                Occupied ({mapData.occupied_boxes})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-blue-400 bg-blue-100" />
                Reserved ({mapData.reserved_boxes})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-red-400 bg-red-100" />
                Unavailable ({mapData.unavailable_boxes})
              </span>
            </div>
          </div>

          {/* Freezer-door 5x5 grid */}
          <div className="overflow-x-auto">
            <div>
              <div className="grid grid-cols-[16px_repeat(5,minmax(0,1fr))] sm:grid-cols-[28px_repeat(5,minmax(0,1fr))] gap-1.5 sm:gap-3 mb-2 text-center text-xs font-medium text-slate-400">
                <div />
                {cols.map((c) => (
                  <div key={c}>{c}</div>
                ))}
              </div>

              <div className="space-y-3">
                {rows.map((row) => (
                  <div key={row} className="grid grid-cols-[16px_repeat(5,minmax(0,1fr))] sm:grid-cols-[28px_repeat(5,minmax(0,1fr))] gap-1.5 sm:gap-3 items-stretch">
                    <div className="flex items-center justify-center text-xs font-medium text-slate-400">
                      {row}
                    </div>
                    {cols.map((col) => {
                      const code = `${row}${col}`;
                      const u = unitByCode.get(code);
                      if (!u) return <div key={code} />;
                      const colors = unitTileColors(u);

                      const summaryText =
                        u.occupied_trays > 0
                          ? `${u.occupied_trays}/${u.total_trays} trays occupied`
                          : u.reserved_boxes > 0
                          ? `${u.reserved_boxes} reserved`
                          : u.unavailable_boxes > 0
                          ? `${u.unavailable_boxes} unavailable`
                          : "Empty";

                      return (
                        <Link
                          key={code}
                          to={`/storage/${mapData.fridge_id}/units/${u.code}`}
                          className={`group rounded-xl border p-1.5 sm:p-3.5 transition-all flex flex-col justify-between min-h-[64px] sm:min-h-[100px] ${colors.box}`}
                        >
                          <div className="flex items-center justify-between">
                            <span className={`font-mono text-sm sm:text-base font-bold ${colors.title}`}>{u.code}</span>
                            {u.occupied_boxes > 0 && (
                              <span className="hidden sm:inline text-[11px] font-medium text-emerald-800 tabular-nums">
                                {u.occupied_boxes}/16
                              </span>
                            )}
                          </div>

                          {/* 4 simple horizontal shelf bars representing Trays T1-T4 */}
                          <div className="flex gap-0.5 sm:gap-1 my-1.5 sm:my-2.5" aria-hidden="true">
                            {[0, 1, 2, 3].map((idx) => {
                              const isOcc = idx < u.occupied_trays;
                              const isRes = !isOcc && u.occupied_trays === 0 && idx < u.reserved_boxes;
                              const isUnav =
                                !isOcc && !isRes && u.occupied_trays === 0 && u.reserved_boxes === 0 && idx < u.unavailable_boxes;
                              return (
                                <span
                                  key={idx}
                                  className={`h-2 flex-1 rounded-full ${
                                    isOcc
                                      ? "bg-emerald-500"
                                      : isRes
                                      ? "bg-blue-500"
                                      : isUnav
                                      ? "bg-red-500"
                                      : "bg-slate-200"
                                  }`}
                                />
                              );
                            })}
                          </div>

                          <p className="hidden sm:block text-[11.5px] font-medium text-slate-600 truncate">{summaryText}</p>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
