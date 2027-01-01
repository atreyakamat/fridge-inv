import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, Package, TestTubes, Snowflake } from "lucide-react";
import { apiRequest } from "../api/client";
import type { GlobalSearchResult } from "../types";
import { LoadingSpinner } from "../components/ui/CommonUI";
import { BoxStatusBadge, SampleStatusBadge } from "../components/ui/StatusBadge";

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [input, setInput] = useState(initialQ);
  const [results, setResults] = useState<GlobalSearchResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInput(initialQ);
    if (!initialQ.trim()) {
      setResults(null);
      return;
    }
    setLoading(true);
    apiRequest<GlobalSearchResult>("/search", { params: { q: initialQ.trim(), limit: 10 } })
      .then(setResults)
      .catch(() => setResults(null))
      .finally(() => setLoading(false));
  }, [initialQ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setSearchParams({ q: input.trim() });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Find</h1>
        <p className="mt-1 text-sm text-slate-500">
          Type a serial number, project, box or name.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 max-w-2xl">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Serial, project, box or name"
            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-700"
        >
          Search
        </button>
      </form>

      {loading ? (
        <LoadingSpinner label="Searching…" />
      ) : !results ? (
        <LatestSamples />
      ) : (
        <div className="space-y-6">
          {(results.samples.length === 10 || results.boxes.length === 10) && (
            <p className="text-sm text-slate-500">Showing the first 10 of each. Type more to narrow it down.</p>
          )}
          {/* Samples */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
              <TestTubes className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-semibold text-slate-900">Sample Batches ({results.samples.length})</h2>
            </div>
            {results.samples.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 text-center">No matching sample batches.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Batch ID</th>
                      <th className="px-4 py-2.5">Serial Range</th>
                      <th className="px-4 py-2.5">Project / Type</th>
                      <th className="px-4 py-2.5">Location (Fridge / Unit / Tray / Box)</th>
                      <th className="px-4 py-2.5">Responsible</th>
                      <th className="px-4 py-2.5">Added By</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {results.samples.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold text-teal-700">
                          <Link to={`/samples/${s.id}`} className="hover:underline">
                            {s.batch_code}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{s.serial_from}–{s.serial_to}</td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-slate-900">{s.source_project}</span>
                          {s.sample_type && <span className="block text-xs text-slate-500">{s.sample_type}</span>}
                        </td>
                        <td className="px-4 py-3">
                          <Link to={`/boxes/${s.box_id}`} className="font-mono text-xs font-semibold text-slate-800 hover:text-teal-700">
                            {s.box_location_code}
                          </Link>
                          <span className="block text-[11px] text-slate-500">
                            {s.fridge_name} / {s.unit_code} / {s.tray_code} / {s.box_code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {s.responsible_user?.full_name ||
                            s.box_responsible_users.map((u) => u.full_name).join(", ") ||
                            "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{s.added_by?.full_name || "—"}</td>
                        <td className="px-4 py-3">
                          <SampleStatusBadge status={s.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Boxes */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
              <Package className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-semibold text-slate-900">Boxes ({results.boxes.length})</h2>
            </div>
            {results.boxes.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 text-center">No matching boxes.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {results.boxes.map((b) => (
                  <Link
                    key={b.id}
                    to={`/boxes/${b.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50"
                  >
                    <div>
                      <p className="font-mono font-semibold text-slate-900">{b.location_code}</p>
                      <p className="text-xs text-slate-500">
                        {b.fridge_name} · {b.active_batch_count} active batch(es) · Responsible:{" "}
                        {b.responsible_users.map((u) => u.full_name).join(", ") || "Unassigned"}
                      </p>
                    </div>
                    <BoxStatusBadge status={b.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Fridges */}
          {results.fridges.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
                <Snowflake className="h-4 w-4 text-teal-600" />
                <h2 className="text-sm font-semibold text-slate-900">Fridges ({results.fridges.length})</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {results.fridges.map((f) => (
                  <Link
                    key={f.id}
                    to={`/storage/${f.id}`}
                    className="flex items-center justify-between px-5 py-3 hover:bg-slate-50"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        <span className="font-mono text-teal-700">{f.code}</span> — {f.name}
                      </p>
                      <p className="text-xs text-slate-500">{f.location}</p>
                    </div>
                    <span className="text-xs text-teal-700 font-medium">Open Storage →</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Shown before anything is typed, so the screen is never blank. */
function LatestSamples() {
  const [items, setItems] = useState<{ id: number; source_project: string; serial_from: string; serial_to: string; box_location_code: string }[]>([]);
  useEffect(() => {
    apiRequest<{ items: typeof items }>("/samples", { params: { page_size: 5 } })
      .then((page) => setItems(page.items))
      .catch(() => {});
  }, []);
  if (!items.length) return <p className="text-sm text-slate-500">Nothing stored yet.</p>;
  return (
    <section className="max-w-2xl">
      <h2 className="mb-2 text-sm font-semibold text-slate-700">Latest samples</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {items.map((s) => (
          <li key={s.id}>
            <Link to={`/samples/${s.id}`} className="flex justify-between gap-3 p-3.5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-slate-900">{s.source_project}</span>
                <span className="block truncate font-mono text-xs text-slate-500">{s.serial_from} – {s.serial_to}</span>
              </span>
              <span className="shrink-0 font-mono text-xs text-slate-600">{s.box_location_code}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
