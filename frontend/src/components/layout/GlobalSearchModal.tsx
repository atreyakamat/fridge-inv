import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, Package, TestTubes, Snowflake, ArrowRight, Loader2 } from "lucide-react";
import { apiRequest } from "../../api/client";
import type { GlobalSearchResult } from "../../types";
import { Modal } from "../ui/Modal";
import { BoxStatusBadge } from "../ui/StatusBadge";

export function GlobalSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiRequest<GlobalSearchResult>("/search", { params: { q, limit: 6 } });
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onClose();
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <Modal open={open} onClose={onClose} title="Global Search" subtitle="Search serial numbers, batches, boxes, fridges, projects, or users" maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. S10025, F01-A3-T2-B4, SB-2026-0004, ONC-2026, Maya..."
          className="w-full rounded-lg border border-slate-300 pl-10 pr-24 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
        >
          View All
        </button>
      </form>

      <div className="mt-4 space-y-4 max-h-[55vh] overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin mr-2 text-teal-600" />
            Searching laboratory records...
          </div>
        )}

        {!loading && results && (
          <>
            {results.samples.length === 0 && results.boxes.length === 0 && results.fridges.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                No records found matching &ldquo;{results.query}&rdquo;.
              </p>
            )}

            {results.samples.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <TestTubes className="h-3.5 w-3.5" />
                  Sample Batches ({results.samples.length})
                </p>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  {results.samples.map((s) => (
                    <Link
                      key={s.id}
                      to={`/samples/${s.id}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">
                          <span className="font-mono text-teal-700">{s.batch_code}</span> · {s.source_project}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          Serials: <span className="font-mono">{s.serial_from}–{s.serial_to}</span> · Location:{" "}
                          <span className="font-mono font-medium text-slate-700">{s.box_location_code}</span> · Added by:{" "}
                          {s.added_by?.full_name || "—"}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {results.boxes.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5" />
                  Boxes ({results.boxes.length})
                </p>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  {results.boxes.map((b) => (
                    <Link
                      key={b.id}
                      to={`/boxes/${b.id}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-mono font-semibold text-slate-900">{b.location_code}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {b.fridge_name} · {b.active_batch_count} active batch(es) · Responsible:{" "}
                          {b.responsible_users.map((u) => u.full_name).join(", ") || "Unassigned"}
                        </p>
                      </div>
                      <BoxStatusBadge status={b.status} />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {results.fridges.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <Snowflake className="h-3.5 w-3.5" />
                  Fridges ({results.fridges.length})
                </p>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  {results.fridges.map((f) => (
                    <Link
                      key={f.id}
                      to={`/storage/${f.id}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          <span className="font-mono text-teal-700">{f.code}</span> — {f.name}
                        </p>
                        <p className="text-xs text-slate-500">{f.location}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
