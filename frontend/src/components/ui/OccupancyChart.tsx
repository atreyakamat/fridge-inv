import { useState } from "react";
import type { Fridge } from "../../types";

export function OccupancyChart({ fridges }: { fridges: Fridge[] }) {
  const [selectedFridgeId, setSelectedFridgeId] = useState<string>("all");

  const filtered =
    selectedFridgeId === "all"
      ? fridges
      : fridges.filter((f) => String(f.id) === selectedFridgeId);

  const totals = filtered.reduce(
    (acc, f) => ({
      occupied: acc.occupied + f.stats.occupied_boxes,
      empty: acc.empty + f.stats.empty_boxes,
      reserved: acc.reserved + f.stats.reserved_boxes,
      unavailable: acc.unavailable + f.stats.unavailable_boxes,
      total: acc.total + f.stats.total_boxes,
    }),
    { occupied: 0, empty: 0, reserved: 0, unavailable: 0, total: 0 }
  );

  const segments = [
    { key: "occupied", label: "Occupied", value: totals.occupied, color: "bg-emerald-500", dot: "bg-emerald-500", text: "text-emerald-700" },
    { key: "reserved", label: "Reserved", value: totals.reserved, color: "bg-blue-500", dot: "bg-blue-500", text: "text-blue-700" },
    { key: "unavailable", label: "Unavailable", value: totals.unavailable, color: "bg-red-500", dot: "bg-red-500", text: "text-red-700" },
    { key: "empty", label: "Empty", value: totals.empty, color: "bg-slate-200", dot: "bg-slate-300", text: "text-slate-600" },
  ];

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900">Storage Occupancy</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribution of occupied, reserved, unavailable, and empty boxes
          </p>
        </div>
        <select
          value={selectedFridgeId}
          onChange={(e) => setSelectedFridgeId(e.target.value)}
          aria-label="Filter occupancy chart by fridge"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
        >
          <option value="all">All Fridges ({fridges.length})</option>
          {fridges.map((f) => (
            <option key={f.id} value={f.id}>
              {f.code} — {f.name}
            </option>
          ))}
        </select>
      </div>

      {/* Summary segmented distribution bar */}
      <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
        {totals.total > 0 &&
          segments.map((seg) =>
            seg.value > 0 ? (
              <div
                key={seg.key}
                className={`${seg.color} h-full transition-all duration-300`}
                style={{ width: `${(seg.value / totals.total) * 100}%` }}
                title={`${seg.label}: ${seg.value} (${((seg.value / totals.total) * 100).toFixed(1)}%)`}
              />
            ) : null
          )}
      </div>

      {/* Metric Legend Strip */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {segments.map((seg) => {
          const pct = totals.total > 0 ? ((seg.value / totals.total) * 100).toFixed(1) : "0.0";
          return (
            <div key={seg.key} className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className={`h-2 w-2 rounded-full ${seg.dot}`} />
                {seg.label}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className={`text-base font-semibold tabular-nums ${seg.text}`}>
                  {seg.value.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Per-fridge comparative horizontal stacked bars */}
      <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
        {filtered.map((f) => {
          const t = Math.max(f.stats.total_boxes, 1);
          const occW = (f.stats.occupied_boxes / t) * 100;
          const resW = (f.stats.reserved_boxes / t) * 100;
          const unavW = (f.stats.unavailable_boxes / t) * 100;
          return (
            <div key={f.id} className="grid grid-cols-[120px_1fr_76px] items-center gap-3 text-xs">
              <div className="truncate">
                <span className="font-mono font-semibold text-slate-800">{f.code}</span>
                <span className="text-slate-500 ml-1.5">{f.name.replace(f.code, "").trim()}</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                {occW > 0 && (
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${occW}%` }}
                    title={`Occupied: ${f.stats.occupied_boxes}`}
                  />
                )}
                {resW > 0 && (
                  <div
                    className="bg-blue-500 h-full"
                    style={{ width: `${resW}%` }}
                    title={`Reserved: ${f.stats.reserved_boxes}`}
                  />
                )}
                {unavW > 0 && (
                  <div
                    className="bg-red-500 h-full"
                    style={{ width: `${unavW}%` }}
                    title={`Unavailable: ${f.stats.unavailable_boxes}`}
                  />
                )}
              </div>
              <div className="text-right tabular-nums text-slate-600 font-medium">
                {f.stats.occupied_boxes}/{f.stats.total_boxes}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
