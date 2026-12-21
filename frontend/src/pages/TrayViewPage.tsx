import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { User, Package, ArrowRight, Plus } from "lucide-react";
import { apiRequest } from "../api/client";
import type { BoxStatus, TrayDetail } from "../types";
import { useAuth } from "../context/AuthContext";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { BoxStatusBadge } from "../components/ui/StatusBadge";

const TOP_STRIPE: Record<BoxStatus, string> = {
  EMPTY: "bg-slate-300",
  OCCUPIED: "bg-emerald-500",
  RESERVED: "bg-blue-500",
  UNAVAILABLE: "bg-red-500",
};

export function TrayViewPage() {
  const { fridgeId, unitCode, trayCode } = useParams();
  const { canWrite } = useAuth();
  const [tray, setTray] = useState<TrayDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fridgeId || !unitCode || !trayCode) return;
    setLoading(true);
    apiRequest<TrayDetail>(`/storage/fridges/${fridgeId}/units/${unitCode}/trays/${trayCode}`)
      .then(setTray)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load tray"))
      .finally(() => setLoading(false));
  }, [fridgeId, unitCode, trayCode]);

  if (loading) return <LoadingSpinner label="Opening tray..." />;
  if (error || !tray) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || "Tray not found."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Storage Explorer", to: "/storage" },
          { label: tray.fridge_name, to: `/storage/${tray.fridge_id}` },
          { label: `Unit ${tray.unit_code}`, to: `/storage/${tray.fridge_id}/units/${tray.unit_code}` },
          { label: `Tray ${tray.code}` },
        ]}
      />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Tray <span className="font-mono">{tray.code}</span>
          <span className="ml-3 text-base font-normal text-slate-500">
            {tray.occupied_boxes}/{tray.total_boxes} boxes occupied
          </span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          <span className="font-mono">{tray.location_code}</span> · {tray.empty_boxes} empty
          {tray.reserved_boxes > 0 ? ` · ${tray.reserved_boxes} reserved` : ""}
          {tray.unavailable_boxes > 0 ? ` · ${tray.unavailable_boxes} unavailable` : ""}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {tray.boxes.map((box) => (
          <div
            key={box.id}
            className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col justify-between"
          >
            <div className={`h-1.5 w-full ${TOP_STRIPE[box.status]}`} />
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 font-mono">Box {box.code}</h2>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">{box.location_code}</p>
                  </div>
                  <BoxStatusBadge status={box.status} />
                </div>

                <div className="mt-5 space-y-3 text-sm">
                  <div className="flex items-center gap-2.5 text-slate-700">
                    <Package className="h-4 w-4 text-slate-400 shrink-0" />
                    <span>
                      {box.active_batch_count === 0
                        ? "Empty — no sample batches stored"
                        : `${box.active_batch_count} active sample batch${box.active_batch_count === 1 ? "" : "es"}`}
                    </span>
                  </div>

                  <div className="flex items-start gap-2.5 text-slate-700">
                    <User className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-xs text-slate-500 block">Responsible</span>
                      <span className="font-medium text-slate-900">
                        {box.responsible_users.length > 0
                          ? box.responsible_users.map((u) => u.full_name).join(", ")
                          : "Unassigned"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                {canWrite && box.status !== "UNAVAILABLE" ? (
                  <Link
                    to={`/samples/new?box_id=${box.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Samples
                  </Link>
                ) : (
                  <span />
                )}
                <Link
                  to={`/boxes/${box.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 hover:border-teal-400"
                >
                  Open Box <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
