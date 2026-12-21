import { Link } from "react-router-dom";
import { Snowflake, ArrowRight, Settings2 } from "lucide-react";
import type { Fridge } from "../../types";
import { FridgeStatusBadge } from "./StatusBadge";

export function FridgeCard({
  fridge,
  showManage = false,
  footerExtra,
}: {
  fridge: Fridge;
  showManage?: boolean;
  footerExtra?: React.ReactNode;
}) {
  const s = fridge.stats;
  const total = Math.max(s.total_boxes, 1);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-teal-300 transition-colors flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#142338]/5 text-[#142338] border border-slate-200/80">
              <Snowflake className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold text-slate-900 truncate">{fridge.name}</h3>
                <span className="font-mono text-[11px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                  {fridge.code}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {fridge.location}
                {fridge.temperature_info ? ` · ${fridge.temperature_info}` : ""}
              </p>
            </div>
          </div>
          <FridgeStatusBadge status={fridge.status} />
        </div>

        <div className="mt-5">
          <div className="flex items-baseline justify-between mb-1.5">
            <p className="text-xs text-slate-600 tabular-nums">
              <span className="text-lg font-semibold text-slate-900">{s.occupied_boxes}</span> occupied ·{" "}
              <span className="font-medium text-slate-800">{s.empty_boxes}</span> available
            </p>
            <span className="text-xs font-semibold text-teal-700 tabular-nums">{s.occupancy_percentage}%</span>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${(s.occupied_boxes / total) * 100}%` }}
              title={`Occupied: ${s.occupied_boxes}`}
            />
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${(s.reserved_boxes / total) * 100}%` }}
              title={`Reserved: ${s.reserved_boxes}`}
            />
            <div
              className="h-full bg-red-500 transition-all"
              style={{ width: `${(s.unavailable_boxes / total) * 100}%` }}
              title={`Unavailable: ${s.unavailable_boxes}`}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {s.occupied_boxes} occupied
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              {s.reserved_boxes} reserved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
              {s.unavailable_boxes} unavailable
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <Link
          to={`/storage/${fridge.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
        >
          View Fridge <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <div className="flex items-center gap-2">
          {showManage && (
            <Link
              to={`/fridges/${fridge.id}`}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <Settings2 className="h-3 w-3" />
              Manage
            </Link>
          )}
          {footerExtra}
        </div>
      </div>
    </div>
  );
}
