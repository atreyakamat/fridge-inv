import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, Package, ArrowRight, SlidersHorizontal } from "lucide-react";
import { apiRequest } from "../api/client";
import type { BoxStatus, BoxSummary, Fridge, Paginated, UserBrief } from "../types";
import { EmptyState, LoadingSpinner, Pagination } from "../components/ui/CommonUI";
import { BoxStatusBadge } from "../components/ui/StatusBadge";

const UNIT_CODES = ["A", "B", "C", "D", "E"].flatMap((r) => [1, 2, 3, 4, 5].map((c) => `${r}${c}`));
const TRAY_CODES = ["T1", "T2", "T3", "T4"];

const STATUS_TABS: { value: BoxStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "OCCUPIED", label: "Occupied" },
  { value: "EMPTY", label: "Empty" },
  { value: "RESERVED", label: "Reserved" },
  { value: "UNAVAILABLE", label: "Unavailable" },
];

export function BoxesPage() {
  const [searchParams] = useSearchParams();
  const [fridges, setFridges] = useState<Fridge[]>([]);
  const [users, setUsers] = useState<UserBrief[]>([]);

  const [search, setSearch] = useState("");
  const [fridgeId, setFridgeId] = useState(searchParams.get("fridge_id") || "");
  const [unitCode, setUnitCode] = useState("");
  const [trayCode, setTrayCode] = useState("");
  const [statusFilter, setStatusFilter] = useState<BoxStatus | "">("");
  const [respUserId, setRespUserId] = useState("");
  const [sortBy, setSortBy] = useState("location_code");
  const [sortDir, setSortDir] = useState("asc");
  const [showFilters, setShowFilters] = useState(Boolean(searchParams.get("fridge_id")));
  const [page, setPage] = useState(1);

  const [data, setData] = useState<Paginated<BoxSummary> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<Fridge[]>("/fridges").then(setFridges).catch(() => {});
    apiRequest<UserBrief[]>("/users/brief", { params: { active_only: false } }).then(setUsers).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<Paginated<BoxSummary>>("/boxes", {
        params: {
          search: search.trim() || undefined,
          fridge_id: fridgeId || undefined,
          unit_code: unitCode || undefined,
          tray_code: trayCode || undefined,
          status: statusFilter || undefined,
          responsible_user_id: respUserId || undefined,
          sort_by: sortBy,
          sort_dir: sortDir,
          page,
          page_size: 10,
        },
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [search, fridgeId, unitCode, trayCode, statusFilter, respUserId, sortBy, sortDir, page]);

  useEffect(() => {
    const t = window.setTimeout(() => load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const hasExtraFilters = Boolean(fridgeId || unitCode || trayCode || respUserId);

  const resetFilters = () => {
    setSearch("");
    setFridgeId("");
    setUnitCode("");
    setTrayCode("");
    setStatusFilter("");
    setRespUserId("");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Boxes</h1>
        <p className="mt-1 text-sm text-slate-500">Find any box by ID, status, or owner.</p>
      </div>

      {/* Simple top bar: Search + Status pills + More Filters toggle */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search Box ID (e.g. F01-A3-T2-B4)"
              className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.label}
                  onClick={() => {
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active ? "bg-[#142338] text-white" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              showFilters || hasExtraFilters
                ? "border-teal-300 bg-teal-50 text-teal-800"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </button>
        </div>

        {showFilters && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={fridgeId}
              onChange={(e) => {
                setFridgeId(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Fridges</option>
              {fridges.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.code})
                </option>
              ))}
            </select>
            <select
              value={unitCode}
              onChange={(e) => {
                setUnitCode(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Units</option>
              {UNIT_CODES.map((u) => (
                <option key={u} value={u}>
                  Unit {u}
                </option>
              ))}
            </select>
            <select
              value={trayCode}
              onChange={(e) => {
                setTrayCode(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Trays</option>
              {TRAY_CODES.map((t) => (
                <option key={t} value={t}>
                  Tray {t}
                </option>
              ))}
            </select>
            <select
              value={respUserId}
              onChange={(e) => {
                setRespUserId(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Any Owner</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <select
                value={`${sortBy}:${sortDir}`}
                onChange={(e) => {
                  const [by, dir] = e.target.value.split(":");
                  setSortBy(by);
                  setSortDir(dir);
                }}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="location_code:asc">ID (A→Z)</option>
                <option value="location_code:desc">ID (Z→A)</option>
                <option value="status:asc">Status</option>
                <option value="updated_at:desc">Recently Updated</option>
              </select>
              <button
                onClick={resetFilters}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap px-1"
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading boxes..." />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No boxes found"
          description="Try clearing your search or choosing a different status filter."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/80 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Box ID</th>
                  <th className="px-5 py-3">Fridge</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Samples</th>
                  <th className="px-5 py-3">Responsible</th>
                  <th className="px-5 py-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((box) => (
                  <tr key={box.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                      <Link to={`/boxes/${box.id}`} className="hover:text-teal-700">
                        {box.location_code}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{box.fridge_name}</td>
                    <td className="px-5 py-3.5">
                      <BoxStatusBadge status={box.status} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 tabular-nums">
                      {box.active_batch_count === 0
                        ? "—"
                        : `${box.active_batch_count} batch${box.active_batch_count === 1 ? "" : "es"}`}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {box.responsible_users.length > 0
                        ? box.responsible_users.map((u) => u.full_name).join(", ")
                        : <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Link
                        to={`/boxes/${box.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                      >
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            total={data.total}
            pageSize={data.page_size}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
