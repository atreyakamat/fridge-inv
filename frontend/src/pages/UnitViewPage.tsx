import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, User } from "lucide-react";
import { apiRequest } from "../api/client";
import type { BoxStatus, UnitDetail } from "../types";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { LoadingSpinner } from "../components/ui/CommonUI";

const BOX_TILE: Record<BoxStatus, { card: string; dot: string; label: string }> = {
  EMPTY: {
    card: "border-slate-200 bg-slate-50/70 hover:border-teal-400 hover:bg-white",
    dot: "bg-slate-400",
    label: "Empty",
  },
  OCCUPIED: {
    card: "border-emerald-300 bg-emerald-50/80 hover:border-emerald-500",
    dot: "bg-emerald-500",
    label: "Occupied",
  },
  RESERVED: {
    card: "border-blue-300 bg-blue-50/80 hover:border-blue-500",
    dot: "bg-blue-500",
    label: "Reserved",
  },
  UNAVAILABLE: {
    card: "border-red-300 bg-red-50/80 hover:border-red-500",
    dot: "bg-red-500",
    label: "Unavailable",
  },
};

export function UnitViewPage() {
  const { fridgeId, unitCode } = useParams();
  const [unit, setUnit] = useState<UnitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fridgeId || !unitCode) return;
    setLoading(true);
    apiRequest<UnitDetail>(`/storage/fridges/${fridgeId}/units/${unitCode}`)
      .then(setUnit)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load unit"))
      .finally(() => setLoading(false));
  }, [fridgeId, unitCode]);

  if (loading) return <LoadingSpinner label="Opening unit..." />;
  if (error || !unit) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || "Unit not found."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Storage Explorer", to: "/storage" },
          { label: unit.fridge_name, to: `/storage/${unit.fridge_id}` },
          { label: `Unit ${unit.code}` },
        ]}
      />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Unit {unit.code}
          <span className="ml-3 text-base font-normal text-slate-500">
            {unit.occupied_trays}/{unit.total_trays} trays occupied
          </span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          <span className="font-mono">{unit.location_code}</span> · {unit.occupied_boxes} occupied · {unit.empty_boxes} empty
          {unit.reserved_boxes > 0 ? ` · ${unit.reserved_boxes} reserved` : ""}
          {unit.unavailable_boxes > 0 ? ` · ${unit.unavailable_boxes} unavailable` : ""}
        </p>
      </div>

      {/* Stacked drawers visually mirroring a real 4-tray rack */}
      <div className="space-y-4">
        {unit.trays.map((tray) => (
          <div
            key={tray.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-baseline gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Tray <span className="font-mono">{tray.code}</span>
                </h2>
                <span className="text-sm text-slate-500">
                  {tray.occupied_boxes}/{tray.total_boxes} boxes occupied
                </span>
              </div>
              <Link
                to={`/storage/${unit.fridge_id}/units/${unit.code}/trays/${tray.code}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                Open Tray <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {tray.boxes.map((box) => {
                const st = BOX_TILE[box.status];
                return (
                  <Link
                    key={box.id}
                    to={`/boxes/${box.id}`}
                    className={`rounded-xl border p-4 transition-all ${st.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-base font-bold text-slate-900">{box.code}</span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </div>

                    <p className="mt-3 text-xs text-slate-600">
                      {box.active_batch_count === 0
                        ? "No samples"
                        : `${box.active_batch_count} sample batch${box.active_batch_count === 1 ? "" : "es"}`}
                    </p>

                    <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                      <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {box.responsible_users.length > 0
                          ? box.responsible_users.map((u) => u.full_name).join(", ")
                          : "Unassigned"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
