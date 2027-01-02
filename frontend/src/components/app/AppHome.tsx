import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, LogOut, Search, Snowflake, UserRound, Users, X } from "lucide-react";
import { apiRequest } from "../../api/client";
import { fetchMyBoxes } from "../../api/myBoxes";
import { useAuth } from "../../context/AuthContext";
import type { BoxSummary, Fridge3D } from "../../types";
import { UpdateBanner } from "./UpdateBanner";
import { AdminOverview } from "../AdminOverview";
import { BUILD } from "../../updates";

const round = "flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white";
const row = "flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-base text-slate-800 active:bg-slate-100";

/** The app's first screen: who you are, then which fridge. */
export function AppHome() {
  const { user, isAdmin, logout } = useAuth();
  const [fridges, setFridges] = useState<Fridge3D[] | null>(null);
  const [mine, setMine] = useState<BoxSummary[]>([]);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    apiRequest<Fridge3D[]>("/storage/overview-3d")
      .then(setFridges)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the fridges"));
    if (userId) fetchMyBoxes(userId).then(setMine).catch(() => {});
  }, [userId]);

  return (
    <div className="app-screen overflow-y-auto px-5">
      <header className="my-3 flex shrink-0 items-center justify-between gap-3 rounded-3xl bg-[#0b2a5b] px-5 py-5">
        <h1 className="truncate text-2xl font-semibold text-white">Hi, {user?.full_name.split(" ")[0]}</h1>
        <div className="flex gap-2">
          <Link to="/search" aria-label="Find a sample" className={round}>
            <Search className="h-5 w-5" />
          </Link>
          <button type="button" aria-label="Account" onClick={() => setMenu(true)} className={round}>
            <UserRound className="h-5 w-5" />
          </button>
        </div>
      </header>

      <UpdateBanner />

      {isAdmin && (
        <div className="shrink-0">
          <AdminOverview />
        </div>
      )}

      <h2 className="mb-3 mt-4 text-base text-slate-500">Choose a fridge</h2>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!fridges && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {fridges?.length === 0 && (
        <p className="rounded-2xl bg-white p-5 text-slate-600">
          No fridges yet.{" "}
          {isAdmin ? <Link to="/fridges" className="font-medium text-teal-700">Add the first one</Link> : "Ask your administrator to add one."}
        </p>
      )}
      <ul className="space-y-3 pb-6">
        {fridges?.map((f) => {
          const yours = mine.filter((b) => b.fridge_id === f.id).length;
          const used = f.total_boxes ? Math.round((f.occupied_boxes / f.total_boxes) * 100) : 0;
          return (
            <li key={f.id}>
              <Link to={`/f/${f.id}`} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm transition active:scale-[0.98]">
                <span className="flex h-14 w-12 items-center justify-center rounded-lg bg-[#0b2a5b] text-teal-300">
                  <Snowflake className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-semibold text-slate-900">{f.name}</span>
                  <span className="block truncate text-sm text-slate-500">{f.location}</span>
                  <span className="mt-1.5 block text-sm text-slate-600">
                    {used}% full
                    {yours > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">{yours} yours</span>}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-slate-400" />
              </Link>
            </li>
          );
        })}
      </ul>

      {menu && (
        <div className="fixed inset-0 z-40 flex items-end">
          <button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="absolute inset-0 bg-slate-900/40" />
          <div className="app-sheet relative w-full rounded-t-3xl bg-white p-3">
            <div className="flex items-center justify-between px-3 pb-1">
              <p className="truncate text-sm text-slate-500">{user?.email}</p>
              <button type="button" aria-label="Close" onClick={() => setMenu(false)} className="p-2 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <Link to="/profile" className={row}><UserRound className="h-5 w-5" /> My profile</Link>
            {isAdmin && <Link to="/fridges" className={row}><Snowflake className="h-5 w-5" /> Manage fridges</Link>}
            {isAdmin && <Link to="/users" className={row}><Users className="h-5 w-5" /> People</Link>}
            <button type="button" onClick={logout} className={row}><LogOut className="h-5 w-5" /> Sign out</button>
            {BUILD > 0 && <p className="px-3 pt-2 text-xs text-slate-400">Version {BUILD}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
