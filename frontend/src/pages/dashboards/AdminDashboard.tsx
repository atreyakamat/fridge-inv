import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Snowflake,
  Layers,
  Package,
  Plus,
  TestTubes,
  UserPlus,
  Grid3X3,
  BarChart3,
  ArrowRight,
  CheckCircle2,
  Bookmark,
  Ban,
  Box,
  Users,
} from "lucide-react";
import { apiRequest } from "../../api/client";
import type { DashboardSummary, Fridge3D, SetupChecklist } from "../../types";
import { useAuth } from "../../context/AuthContext";
import { DashboardSkeleton, EmptyState } from "../../components/ui/CommonUI";
import { StatCard } from "../../components/ui/StatCard";
import { FridgeCard } from "../../components/ui/FridgeCard";
import { OccupancyChart } from "../../components/ui/OccupancyChart";
import { Freezer3DCanvas } from "../../components/3d/Freezer3DCanvas";
import {
  SampleStatusBadge,
  cleanDescription,
  formatDate,
  formatRelativeTime,
  formatTodayLabel,
  getGreeting,
  humanizeAction,
} from "../../components/ui/StatusBadge";

export function AdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [checklist, setChecklist] = useState<SetupChecklist | null>(null);
  const [fridges3D, setFridges3D] = useState<Fridge3D[]>([]);
  const [selected3DId, setSelected3DId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<DashboardSummary>("/dashboard"),
      apiRequest<SetupChecklist>("/setup/checklist").catch(() => null),
      apiRequest<Fridge3D[]>("/storage/overview-3d").catch(() => []),
    ])
      .then(([res, chk, list3d]) => {
        if (!active) return;
        setData(res);
        setChecklist(chk);
        setFridges3D(list3d);
        if (list3d.length > 0) setSelected3DId(list3d[0].id);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load dashboard");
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
        {error || "Unable to load administrator dashboard."}
      </div>
    );
  }

  const active3DFridge = fridges3D.find((f) => f.id === selected3DId) || fridges3D[0] || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700">
            {data.lab_name} <span className="text-slate-400">· {formatTodayLabel()}</span>
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {getGreeting()}, {user?.full_name === "System Administrator" ? "Administrator" : user?.full_name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/reports" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <BarChart3 className="h-3.5 w-3.5 text-slate-500" /> View Reports
          </Link>
          <Link to="/users?create=1" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <UserPlus className="h-3.5 w-3.5 text-slate-500" /> Create User
          </Link>
          <Link to="/samples/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F766E]">
            <TestTubes className="h-3.5 w-3.5" /> Register Sample
          </Link>
          <Link to="/fridges?create=1" className="inline-flex items-center gap-1.5 rounded-lg bg-[#142338] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1c304d]">
            <Plus className="h-3.5 w-3.5" /> Register Fridge
          </Link>
        </div>
      </div>

      {/* Getting Started Checklist when fresh */}
      {checklist &&
        (checklist.team_members_count === 0 || checklist.fridges_count === 0 || checklist.active_batches_count === 0) && (
          <div className="rounded-xl border border-teal-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-[14px] font-semibold text-slate-900 mb-3">Getting Started Checklist</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  done: checklist.team_members_count > 0,
                  step: "1",
                  title: "Create Users",
                  desc: checklist.team_members_count > 0 ? `${checklist.team_members_count} team account(s)` : "Add staff accounts",
                  to: "/users?create=1",
                },
                {
                  done: checklist.fridges_count > 0,
                  step: "2",
                  title: "Register Fridge",
                  desc: checklist.fridges_count > 0 ? `${checklist.fridges_count} fridge(s) ready` : "Auto-creates 400 boxes",
                  to: "/fridges?create=1",
                },
                {
                  done: checklist.active_batches_count > 0,
                  step: "3",
                  title: "Register Sample",
                  desc: checklist.active_batches_count > 0 ? `${checklist.active_batches_count} active batch(es)` : "Log your first batch",
                  to: "/samples/new",
                },
              ].map((item) => (
                <Link
                  key={item.step}
                  to={item.to}
                  className={`rounded-lg border p-3.5 flex items-center gap-3 transition-colors ${
                    item.done ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-[#F7F9FC] hover:border-teal-400"
                  }`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${item.done ? "bg-emerald-500 text-white" : "bg-[#142338] text-white"}`}>
                    {item.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : item.step}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{item.desc}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

      {/* Main Split: Left 62% Metrics & Occupancy | Right 38% Live Interactive 3D Fridge Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 flex flex-col gap-5">
          {/* 8 KPI Cards (crisp 4x2 grid with zero truncation) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Fridges" value={data.total_fridges} subtext={`${data.active_fridges} active`} icon={<Snowflake className="h-4 w-4" />} accent="slate" />
            <StatCard label="Units" value={data.total_units} subtext={`${data.total_trays} trays`} icon={<Layers className="h-4 w-4" />} accent="teal" />
            <StatCard label="Boxes" value={data.total_boxes.toLocaleString()} subtext={`${data.active_sample_batches} batches`} icon={<Package className="h-4 w-4" />} accent="blue" />
            <StatCard label="Occupancy" value={`${data.occupancy_percentage}%`} subtext={`${data.occupied_boxes} used`} icon={<CheckCircle2 className="h-4 w-4" />} accent="emerald" />
            <StatCard label="Occupied" value={data.occupied_boxes} icon={<Package className="h-4 w-4" />} accent="emerald" />
            <StatCard label="Empty" value={data.empty_boxes.toLocaleString()} icon={<Grid3X3 className="h-4 w-4" />} accent="slate" />
            <StatCard label="Reserved" value={data.reserved_boxes} icon={<Bookmark className="h-4 w-4" />} accent="blue" />
            <StatCard label="Unavailable" value={data.unavailable_boxes} icon={<Ban className="h-4 w-4" />} accent="red" />
          </div>

          <OccupancyChart fridges={data.fridges} />
        </div>

        {/* Dedicated RIGHT-HAND 3D STORAGE PREVIEW PANEL */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col min-h-[430px]">
          <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#142338] text-teal-400">
                <Box className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  {active3DFridge ? `3D Preview · ${active3DFridge.name}` : "3D Storage Preview"}
                </h2>
                <p className="text-[11px] text-slate-500 truncate">
                  {active3DFridge ? active3DFridge.location : "Add a fridge to inspect live in 3D"}
                </p>
              </div>
            </div>

            {fridges3D.length > 0 && (
              <select
                value={selected3DId ?? ""}
                onChange={(e) => setSelected3DId(Number(e.target.value))}
                aria-label="Select fridge for 3D preview"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono font-semibold text-slate-700"
              >
                {fridges3D.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex-1 min-h-[290px]">
            <Freezer3DCanvas
              fridge={active3DFridge}
              blueprint={!active3DFridge}
              doorOpen
              compact
              onSelectUnit={(unitCode) => {
                if (active3DFridge) {
                  navigate(`/storage-3d?fridge=${active3DFridge.id}&unit=${unitCode}`);
                }
              }}
            />
          </div>

          <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums">
              {active3DFridge ? (
                <>
                  <strong className="text-emerald-700">{active3DFridge.occupied_boxes}</strong> occupied ·{" "}
                  <strong className="text-slate-900">{active3DFridge.empty_boxes}</strong> empty
                </>
              ) : (
                <span>Schematic blueprint (5×5 × 4 × 4)</span>
              )}
            </div>
            <Link
              to={active3DFridge ? `/storage-3d?fridge=${active3DFridge.id}` : "/storage-3d"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
            >
              Open 3D Storage Explorer <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Fridge Overview */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-semibold text-slate-900">Fridge Overview</h2>
          <Link to="/fridges" className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1">
            Manage Fridges <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {data.fridges.length === 0 ? (
          <EmptyState
            icon={<Snowflake className="h-5 w-5" />}
            title="No fridges registered yet"
            description="Register your first fridge to automatically create 25 units, 100 trays, and 400 boxes."
            action={
              <Link to="/fridges?create=1" className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]">
                <Plus className="h-3.5 w-3.5" /> Register First Fridge
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.fridges.map((fridge) => (
              <FridgeCard key={fridge.id} fridge={fridge} showManage />
            ))}
          </div>
        )}
      </div>

      {/* Bottom Triple Row: Recent Sample Registrations + User Overview + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Recent Sample Registrations</h2>
            <Link to="/samples" className="text-xs font-medium text-teal-700 hover:underline">All samples</Link>
          </div>
          {data.recent_samples.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-slate-500">No sample batches registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recent_samples.map((s) => (
                <Link key={s.id} to={`/samples/${s.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      <span className="font-mono text-teal-700">{s.batch_code}</span> · {s.source_project}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      <span className="font-mono">{s.box_location_code}</span> · {formatDate(s.date_stored)}
                    </p>
                  </div>
                  <SampleStatusBadge status={s.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-500" /> User Overview
              </h2>
              <Link to="/users" className="text-xs font-medium text-teal-700 hover:underline">Manage</Link>
            </div>
            <p className="text-3xl font-semibold text-slate-900 tabular-nums">{data.user_summary.total}</p>
            <p className="text-xs text-slate-500 mt-0.5">{data.user_summary.active} active account(s)</p>

            <div className="mt-5 space-y-2.5 text-xs">
              {[
                { key: "ADMIN", label: "Administrators", dot: "bg-[#142338]" },
                { key: "MEMBER", label: "Members", dot: "bg-blue-500" },
                { key: "LAB_USER", label: "Lab Personnel", dot: "bg-[#0D9488]" },
                { key: "VIEWER", label: "Viewers", dot: "bg-slate-400" },
              ].map((r) => (
                <div key={r.key} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-slate-600">
                    <span className={`h-2 w-2 rounded-full ${r.dot}`} />
                    {r.label}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {data.user_summary.by_role[r.key] || 0}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Link to="/users?create=1" className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:border-teal-400 hover:bg-teal-50">
            <UserPlus className="h-3.5 w-3.5" /> Create User
          </Link>
        </div>

        <div className="xl:col-span-4 rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
            <Link to="/activity" className="text-xs font-medium text-teal-700 hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
            {data.recent_activity.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-slate-500">No activity recorded yet.</p>
            ) : (
              data.recent_activity.map((entry) => (
                <div key={entry.id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">{humanizeAction(entry.action)}</p>
                    <span className="text-[11px] text-slate-400 shrink-0">{formatRelativeTime(entry.created_at)}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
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
