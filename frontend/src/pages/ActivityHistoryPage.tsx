import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, History, Search } from "lucide-react";
import { apiRequest } from "../api/client";
import type { ActivityLog, Paginated, UserBrief } from "../types";
import { EmptyState, LoadingSpinner, Pagination } from "../components/ui/CommonUI";
import { formatDateTime, humanizeAction } from "../components/ui/StatusBadge";

export function ActivityHistoryPage() {
  const [actions, setActions] = useState<string[]>([]);
  const [users, setUsers] = useState<UserBrief[]>([]);

  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [userId, setUserId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<Paginated<ActivityLog> | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    apiRequest<string[]>("/activity/actions").then(setActions).catch(() => {});
    apiRequest<UserBrief[]>("/users/brief", { params: { active_only: false } }).then(setUsers).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<Paginated<ActivityLog>>("/activity", {
        params: {
          search: search.trim() || undefined,
          action: action || undefined,
          entity_type: entityType || undefined,
          user_id: userId || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          page_size: 25,
        },
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [search, action, entityType, userId, dateFrom, dateTo, page]);

  useEffect(() => {
    const t = window.setTimeout(() => load(), 160);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Activity History</h1>
        <p className="mt-1 text-sm text-slate-500">Permanent record of every change made in LabVault.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search changes..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {humanizeAction(a)}
            </option>
          ))}
        </select>
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">Everything</option>
          <option value="fridge">Fridges</option>
          <option value="box">Boxes</option>
          <option value="sample_batch">Samples</option>
          <option value="user">Users</option>
          <option value="settings">Settings</option>
        </select>
        <select
          value={userId}
          onChange={(e) => {
            setUserId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">Anyone</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Date from"
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="Date to"
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading activity..." />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No matching activity"
          description="Try clearing your filters."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="divide-y divide-slate-100">
            {data.items.map((entry) => {
              const hasDiff = Boolean(entry.previous_value || entry.new_value);
              const isOpen = expandedId === entry.id;
              return (
                <div key={entry.id} className="px-5 py-3.5 hover:bg-slate-50/50">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-900">
                        <span className="font-medium">{humanizeAction(entry.action)}</span>
                        {entry.entity_label ? (
                          <span className="text-slate-500 font-mono text-xs ml-2">{entry.entity_label}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {entry.performed_by?.full_name || "System"}
                        {entry.description ? ` — ${entry.description.replace(/\[DEMO\]\s*/g, "")}` : ""}
                      </p>
                      {hasDiff && (
                        <button
                          onClick={() => setExpandedId(isOpen ? null : entry.id)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-800"
                        >
                          {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                          {isOpen ? "Hide details" : "Show details"}
                        </button>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {formatDateTime(entry.created_at)}
                    </span>
                  </div>

                  {isOpen && hasDiff && (
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-slate-600 mb-1">Before</p>
                        <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto whitespace-pre-wrap">
                          {entry.previous_value ? JSON.stringify(entry.previous_value, null, 2) : "—"}
                        </pre>
                      </div>
                      <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-3">
                        <p className="font-semibold text-teal-800 mb-1">After</p>
                        <pre className="font-mono text-[11px] text-slate-800 overflow-x-auto whitespace-pre-wrap">
                          {entry.new_value ? JSON.stringify(entry.new_value, null, 2) : "—"}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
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
