import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, History, Snowflake, UserPlus } from "lucide-react";
import { apiRequest } from "../api/client";
import type { DashboardSummary } from "../types";
import { formatRelativeTime, humanizeAction } from "./ui/StatusBadge";

const actions = [
  { to: "/fridges", label: "Fridges", Icon: Snowflake },
  { to: "/users", label: "People", Icon: UserPlus },
  { to: "/reports", label: "Reports", Icon: BarChart3 },
  { to: "/activity", label: "Activity", Icon: History },
];

/** What only an administrator sees: the lab at a glance and the controls. */
export function AdminOverview() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    apiRequest<DashboardSummary>("/dashboard").then(setData).catch(() => setFailed(true));
  }, []);

  const stats = [
    { label: "Fridges", value: data?.active_fridges },
    { label: "Boxes used", value: data && `${data.occupied_boxes}/${data.total_boxes}` },
    { label: "Sample batches", value: data?.active_sample_batches },
    { label: "People", value: data?.user_summary.active },
  ];

  return (
    <section aria-label="Admin overview" className="space-y-3">
      <div className="rounded-3xl bg-[#0b2a5b] p-4 text-white">
        <p className="text-sm font-medium text-teal-300">Admin</p>
        <dl className="mt-2 grid grid-cols-2 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/10 px-3 py-2">
              <dt className="text-xs text-teal-100">{s.label}</dt>
              <dd className="text-2xl font-semibold">{s.value ?? "–"}</dd>
            </div>
          ))}
        </dl>
        {failed && <p role="alert" className="mt-2 text-sm text-teal-100">Could not load the totals.</p>}
      </div>

      <div className="grid grid-cols-4 gap-2">
        {actions.map(({ to, label, Icon }) => (
          <Link key={to} to={to} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white py-3 text-xs font-medium text-teal-900 shadow-sm active:bg-teal-100">
            <Icon className="h-5 w-5 text-teal-600" />
            {label}
          </Link>
        ))}
      </div>

      {data && data.recent_activity.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-teal-900">Recent activity</h2>
          <ul className="mt-1 divide-y divide-teal-50">
            {data.recent_activity.slice(0, 3).map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-2 text-sm">
                <span className="truncate text-slate-700">
                  {humanizeAction(a.action)}
                  {a.performed_by ? ` by ${a.performed_by.full_name}` : ""}
                </span>
                <span className="shrink-0 text-slate-500">{formatRelativeTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
