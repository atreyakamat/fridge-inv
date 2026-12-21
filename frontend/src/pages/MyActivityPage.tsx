import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { apiRequest } from "../api/client";
import type { ActivityLog } from "../types";
import { EmptyState, TableSkeleton } from "../components/ui/CommonUI";
import { cleanDescription, formatDateTime, humanizeAction } from "../components/ui/StatusBadge";

export function MyActivityPage() {
  const [items, setItems] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<ActivityLog[]>("/users/me/activity")
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My Activity</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your personal log of sample registrations, moves, and box updates.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No recorded activity yet"
          description="Actions you perform in LabVault will appear here automatically."
        />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white divide-y divide-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          {items.map((entry) => (
            <div key={entry.id} className="px-5 py-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">
                  {humanizeAction(entry.action)}
                  {entry.entity_label && (
                    <span className="ml-2 font-mono text-xs text-slate-500">{entry.entity_label}</span>
                  )}
                </p>
                {entry.description && (
                  <p className="text-xs text-slate-600 mt-0.5">{cleanDescription(entry.description)}</p>
                )}
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {formatDateTime(entry.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
