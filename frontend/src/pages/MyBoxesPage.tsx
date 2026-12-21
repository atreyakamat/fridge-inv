import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Package, ArrowRight, Plus } from "lucide-react";
import { apiRequest } from "../api/client";
import type { BoxSummary, Paginated } from "../types";
import { useAuth } from "../context/AuthContext";
import { EmptyState, TableSkeleton } from "../components/ui/CommonUI";
import { BoxStatusBadge, formatDateTime } from "../components/ui/StatusBadge";

export function MyBoxesPage() {
  const { user, canWrite } = useAuth();
  const [boxes, setBoxes] = useState<BoxSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    apiRequest<Paginated<BoxSummary>>("/boxes", {
      params: { responsible_user_id: user.id, page_size: 100 },
    })
      .then((res) => setBoxes(res.items))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My Boxes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Physical sample boxes where you are listed as a responsible user.
          </p>
        </div>
        {canWrite && (
          <Link
            to="/samples/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E]"
          >
            <Plus className="h-4 w-4" />
            Register Samples
          </Link>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : boxes.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No boxes assigned to you yet"
          description="Register a sample batch or reserve an empty box in the Storage Explorer to claim ownership."
          action={
            <Link
              to="/storage"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F766E]"
            >
              Open Storage Explorer
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {boxes.map((box) => (
            <div
              key={box.id}
              className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-teal-300 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-lg font-bold text-slate-900">{box.location_code}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {box.fridge_name} · Unit {box.unit_code} · Tray {box.tray_code} · Box {box.code}
                    </p>
                  </div>
                  <BoxStatusBadge status={box.status} />
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <p>
                    Active sample batches:{" "}
                    <strong className="text-slate-900 tabular-nums">{box.active_batch_count}</strong>
                  </p>
                  <p>Updated: {formatDateTime(box.updated_at)}</p>
                  {box.notes && (
                    <p className="mt-2 rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-slate-600 line-clamp-2">
                      {box.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                {canWrite && box.status !== "UNAVAILABLE" ? (
                  <Link
                    to={`/samples/new?box_id=${box.id}`}
                    className="text-xs font-medium text-slate-600 hover:text-teal-700"
                  >
                    + Add Samples
                  </Link>
                ) : (
                  <span />
                )}
                <Link
                  to={`/boxes/${box.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Open Box <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
