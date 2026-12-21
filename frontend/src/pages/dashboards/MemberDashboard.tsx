import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Package, TestTubes, Search, Grid3X3, History, ArrowRight, Bookmark } from "lucide-react";
import { apiRequest } from "../../api/client";
import type { MemberDashboard as MemberDashboardData } from "../../types";
import { useAuth } from "../../context/AuthContext";
import { DashboardSkeleton, EmptyState } from "../../components/ui/CommonUI";
import { StatCard } from "../../components/ui/StatCard";
import {
  BoxStatusBadge,
  SampleStatusBadge,
  cleanDescription,
  formatDate,
  formatRelativeTime,
  formatTodayLabel,
  getGreeting,
  humanizeAction,
} from "../../components/ui/StatusBadge";

export function MemberDashboard() {
  const { user, canWrite } = useAuth();
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<MemberDashboardData>("/dashboard/member")
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load your dashboard");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error || "Unable to load your personal workspace."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Personal Welcome */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">{formatTodayLabel()}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {getGreeting()}, {user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Your assigned boxes, registered sample batches, and recent storage activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/search"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Search className="h-3.5 w-3.5 text-slate-500" />
            Find Sample
          </Link>
          <Link
            to="/storage"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Grid3X3 className="h-3.5 w-3.5 text-slate-500" />
            Storage Explorer
          </Link>
          {canWrite && (
            <Link
              to="/samples/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F766E]"
            >
              <TestTubes className="h-3.5 w-3.5" />
              Register Samples
            </Link>
          )}
        </div>
      </div>

      {/* Personal Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Boxes Assigned to Me"
          value={data.assigned_boxes_count}
          subtext={data.reserved_boxes_count > 0 ? `${data.reserved_boxes_count} reserved for you` : "Physical box responsibility"}
          icon={<Package className="h-4.5 w-4.5" />}
          accent="teal"
        />
        <StatCard
          label="Batches Registered by Me"
          value={data.batches_registered_by_me}
          subtext="Total batches created"
          icon={<TestTubes className="h-4.5 w-4.5" />}
          accent="blue"
        />
        <StatCard
          label="Samples Currently Stored"
          value={data.active_samples_stored}
          subtext="Active sample batches"
          icon={<Bookmark className="h-4.5 w-4.5" />}
          accent="emerald"
        />
        <StatCard
          label="Recent Activities"
          value={data.recent_activity_count}
          subtext="Latest tracked events"
          icon={<History className="h-4.5 w-4.5" />}
          accent="slate"
        />
      </div>

      {/* My Assigned Storage */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-semibold text-slate-900">My Assigned Storage</h2>
          <Link
            to="/my-boxes"
            className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
          >
            View My Boxes <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {data.assigned_boxes.length === 0 ? (
          <EmptyState
            icon={<Package className="h-5 w-5" />}
            title="No boxes assigned to you yet"
            description="When you register samples or reserve a box, your assigned storage locations will appear here."
            action={
              canWrite && (
                <Link
                  to="/samples/new"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F766E]"
                >
                  Register Samples
                </Link>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.assigned_boxes.slice(0, 6).map((box) => (
              <Link
                key={box.id}
                to={`/boxes/${box.id}`}
                className="rounded-xl border border-slate-200/80 bg-white p-5 hover:border-teal-300 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-base font-bold text-slate-900">{box.location_code}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {box.fridge_name} · Unit {box.unit_code} · Tray {box.tray_code}
                    </p>
                  </div>
                  <BoxStatusBadge status={box.status} />
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    <strong className="text-slate-900">{box.active_batch_count}</strong> active batch
                    {box.active_batch_count === 1 ? "" : "es"}
                  </span>
                  <span className="text-teal-700 font-medium">
                    {box.status === "EMPTY" || box.status === "RESERVED" ? "Open / Add →" : "Manage →"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Split: My Recent Samples + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-[15px] font-semibold text-slate-900">My Recent Samples</h2>
            <Link to="/samples" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              All samples
            </Link>
          </div>
          {data.recent_samples.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              You have not registered any sample batches yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-sm">
                <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Batch</th>
                    <th className="px-4 py-2.5">Serial Range</th>
                    <th className="px-4 py-2.5">Project</th>
                    <th className="px-4 py-2.5">Location</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recent_samples.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700 whitespace-nowrap">
                        <Link to={`/samples/${s.id}`} className="hover:underline">
                          {s.batch_code}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {s.serial_from} – {s.serial_to}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-slate-800 truncate max-w-[170px]">{s.source_project}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(s.date_stored)}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          to={`/boxes/${s.box_id}`}
                          className="inline-block font-mono text-[11px] font-semibold bg-slate-100 border border-slate-200 px-2 py-0.5 rounded hover:border-teal-400 whitespace-nowrap"
                        >
                          {s.box_location_code}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <SampleStatusBadge status={s.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-[15px] font-semibold text-slate-900">Recent Activity</h2>
            <Link to="/my-activity" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              View all
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
            {data.recent_activity.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-slate-500">No activity yet.</p>
            ) : (
              data.recent_activity.map((entry) => (
                <div key={entry.id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{humanizeAction(entry.action)}</p>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatRelativeTime(entry.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                    {cleanDescription(entry.description) || entry.entity_label}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
