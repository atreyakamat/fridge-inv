import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, DoorOpen } from "lucide-react";
import { apiRequest } from "../../api/client";
import { fetchMyBoxes } from "../../api/myBoxes";
import { useAuth } from "../../context/AuthContext";
import type { BoxDetail, Fridge3D } from "../../types";
import { BoxPanel } from "../3d/BoxPanel";
import { detectWebGLSupport } from "../3d/utils";

const FridgeScene = lazy(() => import("./FridgeScene"));

const pill = "shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base font-medium text-slate-800 active:bg-slate-100";

/** One fridge, full screen: door, unit, tray, box. Each step is a history entry, so Back undoes it. */
export function AppFridge() {
  const { fridgeId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAdmin, canWrite } = useAuth();
  const [fridges, setFridges] = useState<Fridge3D[] | null>(null);
  const [mine, setMine] = useState<number[]>([]);
  const [box, setBox] = useState<BoxDetail | null>(null);
  const [taking, setTaking] = useState(false);
  const [notice, setNotice] = useState("");
  const [webgl] = useState(detectWebGLSupport);
  const userId = user?.id;

  const fridge = fridges?.find((f) => f.id === Number(fridgeId));
  const unit = fridge?.units.find((u) => u.code === params.get("u")) ?? null;
  const tray = unit ? Number(params.get("t")) || null : null;
  const boxId = tray ? Number(params.get("b")) || null : null;
  const doorOpen = params.has("open") || unit !== null;
  const open = box && box.id === boxId ? box : null;

  const load = useCallback(() => {
    apiRequest<Fridge3D[]>("/storage/overview-3d")
      .then(setFridges)
      .catch((e) => setNotice(e instanceof Error ? e.message : "Could not load the fridge"));
    if (userId) fetchMyBoxes(userId).then((l) => setMine(l.map((b) => b.id))).catch(() => {});
  }, [userId]);
  useEffect(load, [load]);

  const loadBox = useCallback((id: number) => {
    apiRequest<BoxDetail>(`/boxes/${id}`)
      .then(setBox)
      .catch((e) => setNotice(e instanceof Error ? e.message : "Could not open that box"));
  }, []);
  useEffect(() => {
    setNotice("");
    if (boxId) loadBox(boxId);
  }, [boxId, loadBox]);

  const go = (next: { u?: string; t?: number; b?: number }, replace = false) => {
    const q: Record<string, string> = { open: "1" };
    if (next.u) q.u = next.u;
    if (next.t) q.t = String(next.t);
    if (next.b) q.b = String(next.b);
    setParams(q, { replace });
  };
  const back = () => navigate(-1);

  if (!fridge || !user) {
    return (
      <div className="app-screen items-center justify-center gap-3 px-6 text-center text-slate-600">
        <p>{notice || (fridges ? "That fridge is no longer here." : "Loading…")}</p>
        {(fridges || notice) && <button type="button" onClick={() => navigate("/", { replace: true })} className={pill}>Choose a fridge</button>}
      </div>
    );
  }

  const myHere = fridge.units.flatMap((u) => u.boxes.filter((b) => mine.includes(b.id)).map((b) => ({ u, b })));
  const step = [unit && `Unit ${unit.code}`, tray && `Tray ${tray}`, open && `Box ${open.code}`].filter(Boolean).join(" · ");
  const hint =
    notice ||
    (!doorOpen ? "Tap the door to open it." : !unit ? "Tap a drawer to pull it out." : !tray ? "Tap a tray." : !boxId ? "Tap a box to open it." : "");

  return (
    <div className="app-screen">
      <header className="flex items-center gap-3 px-4 py-3">
        <button type="button" aria-label="Back" onClick={back} className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-slate-900">{fridge.name}</h1>
          <p className="truncate text-sm text-slate-500">{step || fridge.location}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1">
        {webgl ? (
          <Suspense fallback={<p className="p-6 text-center text-slate-500">Loading 3D…</p>}>
            <FridgeScene
              fridge={fridge}
              doorOpen={doorOpen}
              unit={unit}
              tray={tray}
              boxId={boxId}
              mine={mine}
              taking={taking}
              onDoor={() => go({})}
              onUnit={(u) => go({ u })}
              onTray={(t) => unit && t !== tray && go({ u: unit.code, t }, tray !== null)}
              onBox={(b) => unit && tray && b.id !== boxId && go({ u: unit.code, t: tray, b: b.id }, boxId !== null)}
            />
          </Suspense>
        ) : (
          <div className="grid h-full grid-cols-5 content-center gap-2 p-4">
            {fridge.units.map((u) => (
              <button key={u.id} type="button" onClick={() => go({ u: u.code })} className={pill}>{u.code}</button>
            ))}
          </div>
        )}
      </div>

      {hint && <p aria-live="polite" className="px-4 py-2 text-center text-sm text-slate-600">{hint}</p>}

      {!doorOpen && (
        <div className="px-4 pb-4">
          <button type="button" onClick={() => go({})} className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3.5 text-base font-semibold text-white">
            <DoorOpen className="h-5 w-5" /> Open fridge
          </button>
        </div>
      )}

      {doorOpen && !unit && myHere.length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-4">
          {myHere.map(({ u, b }) => (
            <button key={b.id} type="button" onClick={() => go({ u: u.code, t: b.tray_number, b: b.id })} className={`${pill} border-amber-400 bg-amber-50`}>
              {u.code} {b.tray_code} {b.code}
            </button>
          ))}
        </div>
      )}

      {unit && !tray && (
        <div className="grid grid-cols-4 gap-2 px-4 pb-4">
          {[1, 2, 3, 4].map((t) => (
            <button key={t} type="button" onClick={() => go({ u: unit.code, t })} className={pill}>Tray {t}</button>
          ))}
        </div>
      )}

      {unit && tray && !boxId && (
        <div className="grid grid-cols-4 gap-2 px-4 pb-4">
          {unit.boxes
            .filter((b) => b.tray_number === tray)
            .sort((a, b) => a.box_number - b.box_number)
            .map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => go({ u: unit.code, t: tray, b: b.id })}
                aria-label={`Box ${b.code}${mine.includes(b.id) ? ", yours" : ""}`}
                className={`${pill} ${mine.includes(b.id) ? "border-amber-400 bg-amber-50" : ""}`}
              >
                {b.code}
                <span className="block text-xs font-normal text-slate-500">{b.active_batch_count || "empty"}</span>
              </button>
            ))}
        </div>
      )}

      {open && (
        <div className="app-sheet max-h-[46%] shrink-0 overflow-y-auto rounded-t-3xl bg-slate-50 shadow-[0_-8px_24px_rgba(15,23,42,0.12)]">
          <BoxPanel
            key={open.id}
            box={open}
            userId={user.id}
            isAdmin={isAdmin}
            canWrite={canWrite}
            mine={mine.includes(open.id)}
            onClose={back}
            onTaking={setTaking}
            onTaken={(s) => {
              setNotice(`Took out ${s.serial_from} to ${s.serial_to}.`);
              loadBox(open.id);
              load();
            }}
          />
        </div>
      )}
    </div>
  );
}
