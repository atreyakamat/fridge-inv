import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Grid3X3, Package } from "lucide-react";
import { apiRequest } from "../api/client";
import type { Fridge } from "../types";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { FridgeStatusBadge, formatDateTime } from "../components/ui/StatusBadge";
import { StatCard } from "../components/ui/StatCard";

export function FridgeDetailPage() {
  const { fridgeId } = useParams();
  const [fridge, setFridge] = useState<Fridge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fridgeId) return;
    setLoading(true);
    apiRequest<Fridge>(`/fridges/${fridgeId}`)
      .then(setFridge)
      .catch((err) => setError(err instanceof Error ? err.message : "Fridge not found"))
      .finally(() => setLoading(false));
  }, [fridgeId]);

  if (loading) return <LoadingSpinner label="Loading fridge details..." />;
  if (error || !fridge) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || "Fridge not found."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Fridges", to: "/fridges" },
          { label: `${fridge.code} — ${fridge.name}` },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-sm font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-md">
              {fridge.code}
            </span>
            <FridgeStatusBadge status={fridge.status} />
            {fridge.is_demo && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                DEMO DATA
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">{fridge.name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{fridge.location}</p>
        </div>

        <div className="flex gap-2">
          <Link
            to={`/boxes?fridge_id=${fridge.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Package className="h-4 w-4" />
            View All Boxes
          </Link>
          <Link
            to={`/storage/${fridge.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
          >
            <Grid3X3 className="h-4 w-4" />
            Open Storage Explorer
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Capacity"
          value={fridge.stats.total_boxes}
          subtext={`${fridge.stats.total_units} units · ${fridge.stats.total_trays} trays`}
          icon={<Grid3X3 className="h-5 w-5" />}
        />
        <StatCard
          label="Occupied Boxes"
          value={fridge.stats.occupied_boxes}
          subtext={`${fridge.stats.active_batches} active sample batch(es)`}
          icon={<Package className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Empty Boxes"
          value={fridge.stats.empty_boxes}
          subtext="Available for assignment"
          icon={<Package className="h-5 w-5" />}
        />
        <StatCard
          label="Reserved / Unavailable"
          value={`${fridge.stats.reserved_boxes} / ${fridge.stats.unavailable_boxes}`}
          subtext={`${fridge.stats.occupancy_percentage}% occupancy`}
          icon={<Package className="h-5 w-5" />}
          accent="blue"
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Fridge Information</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Fridge ID</dt>
            <dd className="mt-1 font-mono font-medium text-slate-900">{fridge.code}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Physical Location</dt>
            <dd className="mt-1 text-slate-900">{fridge.location}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Temperature Information</dt>
            <dd className="mt-1 text-slate-900">{fridge.temperature_info || "Not specified"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Created By</dt>
            <dd className="mt-1 text-slate-900">{fridge.created_by?.full_name || "System"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Created Date</dt>
            <dd className="mt-1 text-slate-900">{formatDateTime(fridge.created_at)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Last Updated</dt>
            <dd className="mt-1 text-slate-900">{formatDateTime(fridge.updated_at)}</dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">Description / Notes</dt>
            <dd className="mt-1 text-slate-700">{fridge.description || "No notes recorded."}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
