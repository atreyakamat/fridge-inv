import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, TestTubes, ArrowRight, SlidersHorizontal } from "lucide-react";
import { apiRequest } from "../api/client";
import type { Fridge, Paginated, SampleBatch, SampleBatchStatus, UserBrief } from "../types";
import { useAuth } from "../context/AuthContext";
import { EmptyState, LoadingSpinner, Pagination } from "../components/ui/CommonUI";
import { SampleStatusBadge, formatDate } from "../components/ui/StatusBadge";

export function SamplesPage() {
  const { canWrite } = useAuth();
  const [fridges, setFridges] = useState<Fridge[]>([]);
  const [users, setUsers] = useState<UserBrief[]>([]);

  const [search, setSearch] = useState("");
  const [fridgeId, setFridgeId] = useState("");
  const [statusFilter, setStatusFilter] = useState<SampleBatchStatus | "">("ACTIVE");
  const [addedById, setAddedById] = useState("");
  const [respUserId, setRespUserId] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<Paginated<SampleBatch> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<Fridge[]>("/fridges").then(setFridges).catch(() => {});
    apiRequest<UserBrief[]>("/users/brief", { params: { active_only: false } }).then(setUsers).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<Paginated<SampleBatch>>("/samples", {
        params: {
          search: search.trim() || undefined,
          fridge_id: fridgeId || undefined,
          status: statusFilter || undefined,
          added_by_id: addedById || undefined,
          responsible_user_id: respUserId || undefined,
          page,
          page_size: 10,
        },
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [search, fridgeId, statusFilter, addedById, respUserId, page]);

  useEffect(() => {
    const t = window.setTimeout(() => load(), 180);
    return () => window.clearTimeout(t);
  }, [load]);

  const hasExtraFilters = Boolean(fridgeId || addedById || respUserId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Samples</h1>
          <p className="mt-1 text-sm text-slate-500">All stored sample batches and where to find them.</p>
        </div>

        {canWrite && (
          <Link
            to="/samples/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            Add Samples
          </Link>
        )}
      </div>

      {/* Simple filter bar */}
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
              placeholder="Search serial, batch ID, project, or box..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {[
              { value: "ACTIVE" as const, label: "Active" },
              { value: "ARCHIVED" as const, label: "Archived" },
              { value: "" as const, label: "All" },
            ].map((tab) => (
              <button
                key={tab.label}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === tab.value ? "bg-[#0b2a5b] text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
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
          <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              value={addedById}
              onChange={(e) => {
                setAddedById(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Added By (Any)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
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
              <option value="">Responsible (Any)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading samples..." />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<TestTubes className="h-5 w-5" />}
          title="No sample batches found"
          description="Try a different search or add a new sample batch."
          action={
            canWrite && (
              <Link
                to="/samples/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" /> Add Samples
              </Link>
            )
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/80 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Batch &amp; Serials</th>
                  <th className="px-5 py-3">Project / Type</th>
                  <th className="px-5 py-3">Box Location</th>
                  <th className="px-5 py-3">Added By</th>
                  <th className="px-5 py-3">Stored</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Link to={`/samples/${s.id}`} className="font-mono font-semibold text-teal-700 hover:underline">
                        {s.batch_code}
                      </Link>
                      <p className="font-mono text-xs text-slate-500 mt-0.5">
                        {s.serial_from} – {s.serial_to}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-900 font-medium">{s.source_project}</p>
                      {s.sample_type && <p className="text-xs text-slate-500">{s.sample_type}</p>}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Link
                        to={`/boxes/${s.box_id}`}
                        className="font-mono text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md hover:border-teal-400"
                      >
                        {s.box_location_code}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap">
                      {s.added_by?.full_name || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(s.date_stored)}
                    </td>
                    <td className="px-5 py-3.5">
                      <SampleStatusBadge status={s.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Link
                        to={`/samples/${s.id}`}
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
