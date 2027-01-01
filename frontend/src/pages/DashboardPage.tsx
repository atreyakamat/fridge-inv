import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Box, ChevronRight, Plus, Search, Snowflake } from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { Fridge, SampleBatch } from "../types";
import { LoadingSpinner } from "../components/ui/CommonUI";

const card = "rounded-xl border border-slate-200 bg-white";

/** One home screen for everyone: find a sample, add a sample, open a fridge. */
export function DashboardPage() {
  const { user, isAdmin, canWrite } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [fridges, setFridges] = useState<Fridge[] | null>(null);
  const [recent, setRecent] = useState<SampleBatch[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Fridge[]>("/fridges")
      .then(setFridges)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the fridges."));
    apiRequest<{ items: SampleBatch[] }>("/samples", { params: { page_size: 5 } })
      .then((page) => setRecent(page.items))
      .catch(() => setRecent([]));
  }, []);

  const find = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Hello, {user?.full_name.split(" ")[0]}</h1>

      <form onSubmit={find} className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          aria-label="Find a sample"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a sample, project or box"
          className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
        />
      </form>

      <div className="grid grid-cols-2 gap-3">
        {canWrite && (
          <Link to="/samples/new" className="flex items-center justify-center gap-2 rounded-xl bg-teal-600 py-4 text-sm font-semibold text-white">
            <Plus className="h-5 w-5" /> Add samples
          </Link>
        )}
        <Link to="/storage-3d" className={`${card} flex items-center justify-center gap-2 py-4 text-sm font-semibold text-slate-800`}>
          <Box className="h-5 w-5" /> 3D view
        </Link>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Fridges</h2>
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        {!error && !fridges && <LoadingSpinner />}
        {fridges?.length === 0 && (
          <div className={`${card} p-5 text-center text-sm text-slate-600`}>
            {isAdmin ? (
              <>
                <p>Start by adding your first fridge.</p>
                <Link to="/fridges" className="mt-3 inline-block rounded-lg bg-teal-600 px-4 py-2 font-semibold text-white">Add a fridge</Link>
              </>
            ) : (
              <p>No fridges yet. Ask your administrator to add one.</p>
            )}
          </div>
        )}
        <ul className="space-y-2">
          {fridges?.map((f) => (
            <li key={f.id}>
              <Link to={`/storage/${f.id}`} className={`${card} flex items-center gap-3 p-3.5`}>
                <Snowflake className="h-5 w-5 shrink-0 text-teal-600" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">{f.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {f.location} · {f.stats.occupied_boxes} of {f.stats.total_boxes} boxes used
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {recent.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Latest samples</h2>
            <Link to="/samples" className="text-sm font-medium text-teal-700">See all</Link>
          </div>
          <ul className={`${card} divide-y divide-slate-100`}>
            {recent.map((s) => (
              <li key={s.id}>
                <Link to={`/samples/${s.id}`} className="flex items-center justify-between gap-3 p-3.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{s.source_project}</span>
                    <span className="block truncate font-mono text-xs text-slate-500">{s.serial_from} – {s.serial_to}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
