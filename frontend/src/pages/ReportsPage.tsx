import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { apiRequest, downloadCsv } from "../api/client";
import type { ReportsOverview } from "../types";
import { useToast } from "../context/ToastContext";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { isNativeApp } from "../native";

export function ReportsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<ReportsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<ReportsOverview>("/reports/overview")
      .then(setData)
      .catch((err) => showToast(err instanceof Error ? err.message : "Failed to load reports", "error"))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleExport = async (path: string, filename: string) => {
    try {
      await downloadCsv(path, filename);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  if (loading || !data) return <LoadingSpinner label="Generating storage reports..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live database summaries of fridge occupancy, user assignments, and project storage distribution.
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            onClick={() => handleExport("/reports/export/boxes.csv", "labvault_boxes.csv")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export Boxes CSV
          </button>
          <button
            onClick={() => handleExport("/reports/export/samples.csv", "labvault_samples.csv")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export Samples CSV
          </button>
          {!isNativeApp && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-medium text-white hover:bg-teal-700"
            >
              <Printer className="h-3.5 w-3.5" /> Print Report
            </button>
          )}
        </div>
      </div>

      {/* Occupancy by Fridge */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Occupancy by Fridge</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Fridge</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Total Boxes</th>
                <th className="px-4 py-3">Occupied</th>
                <th className="px-4 py-3">Empty</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Unavailable</th>
                <th className="px-4 py-3">Active Batches</th>
                <th className="px-4 py-3">Occupancy %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.by_fridge.map((row) => (
                <tr key={row.fridge_id}>
                  <td className="px-4 py-3">
                    <span className="font-mono font-semibold text-teal-700">{row.fridge_code}</span> — {row.fridge_name}
                  </td>
                  <td className="px-4 py-3 text-xs">{row.status}</td>
                  <td className="px-4 py-3 tabular-nums">{row.total_boxes}</td>
                  <td className="px-4 py-3 tabular-nums font-medium text-emerald-700">{row.occupied_boxes}</td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{row.empty_boxes}</td>
                  <td className="px-4 py-3 tabular-nums text-sky-700">{row.reserved_boxes}</td>
                  <td className="px-4 py-3 tabular-nums text-rose-700">{row.unavailable_boxes}</td>
                  <td className="px-4 py-3 tabular-nums">{row.active_batches}</td>
                  <td className="px-4 py-3 min-w-[140px]">
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${row.occupancy_percentage}%` }}
                        />
                      </div>
                      <span className="tabular-nums font-semibold w-11 text-right">{row.occupancy_percentage}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Two-column lower grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Utilization by User</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Boxes Assigned</th>
                  <th className="px-4 py-3">Occupied</th>
                  <th className="px-4 py-3">Batches Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.by_user.map((u) => (
                  <tr key={u.user_id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-500 font-mono">{u.username}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{u.assigned_boxes}</td>
                    <td className="px-4 py-3 tabular-nums text-emerald-700">{u.occupied_assigned_boxes}</td>
                    <td className="px-4 py-3 tabular-nums">{u.added_active_batches}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Active Batches by Source / Project</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Source / Project</th>
                  <th className="px-4 py-3">Active Batches</th>
                  <th className="px-4 py-3">Boxes Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.by_project.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-slate-500 text-sm">
                      No active sample batches.
                    </td>
                  </tr>
                ) : (
                  data.by_project.map((p) => (
                    <tr key={p.source_project}>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.source_project}</td>
                      <td className="px-4 py-3 tabular-nums">{p.active_batches}</td>
                      <td className="px-4 py-3 tabular-nums">{p.unique_boxes}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
