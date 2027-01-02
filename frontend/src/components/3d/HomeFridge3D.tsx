import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, DoorOpen, Maximize2 } from "lucide-react";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import type { BoxDetail, BoxSummary, Fridge3D, Paginated, Unit3D } from "../../types";
import { BoxPanel } from "./BoxPanel";
import { Freezer3DCanvas } from "./Freezer3DCanvas";
import { STATUS_HEX } from "./utils";

const chip = "shrink-0 rounded-full border px-3 py-1.5 text-sm";
const button = "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700";

async function fetchMyBoxIds(userId: number): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 1; ; page++) {
    const params = { responsible_user_id: userId, page, page_size: 200 };
    const res = await apiRequest<Paginated<BoxSummary>>("/boxes", { params });
    ids.push(...res.items.map((b) => b.id));
    if (!res.items.length || ids.length >= res.total) return ids;
  }
}

const plural = (n: number) => `${n} ${n === 1 ? "box" : "boxes"}`;

/** The fridges on the home screen: open the door, pull out a unit, open a box. */
export function HomeFridge3D() {
  const { user, isAdmin, canWrite } = useAuth();
  const [fridges, setFridges] = useState<Fridge3D[]>([]);
  const [mine, setMine] = useState<number[]>([]);
  const [fridgeId, setFridgeId] = useState<number | null>(null);
  const [doorOpen, setDoorOpen] = useState(false);
  const [unitCode, setUnitCode] = useState<string | null>(null);
  const [box, setBox] = useState<BoxDetail | null>(null);
  const [notice, setNotice] = useState("");
  const [reset, setReset] = useState(0);
  const userId = user?.id;
  const card = useRef<HTMLDivElement>(null);
  const openId = box?.id;

  // Bring the model and the box contents on screen together.
  useEffect(() => {
    if (openId) card.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [openId]);

  const load = useCallback(() => {
    apiRequest<Fridge3D[]>("/storage/overview-3d")
      .then(setFridges)
      .catch(() => setNotice("Could not load the fridges. Check your connection."));
    if (userId) fetchMyBoxIds(userId).then(setMine).catch(() => {});
  }, [userId]);

  useEffect(load, [load]);

  const fridge = fridges.find((f) => f.id === fridgeId) ?? fridges[0];
  if (!fridge || !user) return null;

  const unit: Unit3D | undefined = fridge.units.find((u) => u.code === unitCode);
  const mineIn = (u: Unit3D) => u.boxes.filter((b) => mine.includes(b.id)).length;
  const mineHere = fridge.units.reduce((n, u) => n + mineIn(u), 0);

  const leaveBox = () => {
    setBox(null);
    setNotice("");
  };
  const showWholeFridge = () => {
    leaveBox();
    setUnitCode(null);
    setReset((n) => n + 1);
  };
  const openBox = (id: number) => {
    setNotice("");
    apiRequest<BoxDetail>(`/boxes/${id}`)
      .then(setBox)
      .catch((e) => setNotice(e instanceof Error ? e.message : "Could not open that box"));
  };
  const back = () => {
    if (box) leaveBox();
    else if (unit) showWholeFridge();
    else setDoorOpen(false);
  };

  // The one quiet line that says where you are and what you can do next.
  let hint: string;
  if (notice) hint = notice;
  else if (box) {
    if (!canWrite) hint = "You can look, but your account cannot change samples.";
    else if (isAdmin || mine.includes(box.id)) hint = "Take out what you need, or add more.";
    else hint = "You can take out only samples you added.";
  } else if (unit) {
    const n = mineIn(unit);
    hint = n ? `Unit ${unit.code} has ${plural(n)} of yours, tagged amber.` : `Unit ${unit.code}. Tap a box to open it.`;
  } else if (doorOpen) {
    hint = mineHere ? "Amber tags mark your units. Tap one to pull it out." : "Tap a unit to pull it out.";
  } else {
    hint = mineHere ? `You look after ${plural(mineHere)} here. Open the door.` : "Open the door to look inside.";
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700">{fridge.name}</h2>
        <Link to={`/storage-3d?fridge=${fridge.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-teal-700">
          <Maximize2 className="h-3.5 w-3.5" /> Full view
        </Link>
      </div>

      {fridges.length > 1 && (
        <div className="mb-2 flex gap-2 overflow-x-auto">
          {fridges.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === fridge.id}
              onClick={() => {
                setFridgeId(f.id);
                setDoorOpen(false);
                showWholeFridge();
              }}
              className={`${chip} ${f.id === fridge.id ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}

      <div ref={card} className="scroll-mt-20 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className={box ? "h-[260px]" : "h-[380px]"}>
          <Freezer3DCanvas
            fridge={fridge}
            selectedUnitCode={unit?.code ?? null}
            selectedBoxCode={box?.location_code ?? null}
            doorOpen={doorOpen}
            compact
            resetSignal={reset}
            mineBoxIds={mine}
            onDoorClick={() => setDoorOpen(true)}
            onSelectUnit={(code) => {
              setDoorOpen(true);
              setUnitCode(code);
              leaveBox();
            }}
            onSelectBox={(b) => openBox(b.id)}
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
          <p aria-live="polite" className="text-xs text-slate-600">{hint}</p>
          {doorOpen ? (
            <button type="button" onClick={back} className={button}>
              <ArrowLeft className="h-3.5 w-3.5" /> {box || unit ? "Back" : "Close door"}
            </button>
          ) : (
            <button type="button" onClick={() => setDoorOpen(true)} className={button}>
              <DoorOpen className="h-3.5 w-3.5" /> Open door
            </button>
          )}
        </div>

        {unit && !box && (
          <div className="grid grid-cols-4 gap-1.5 border-t border-slate-100 p-3">
            {[...unit.boxes]
              .sort((a, b) => a.tray_number - b.tray_number || a.box_number - b.box_number)
              .map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => openBox(b.id)}
                  aria-label={`Box ${b.location_code}, ${STATUS_HEX[b.status].label}${mine.includes(b.id) ? ", yours" : ""}`}
                  className={`flex items-center justify-center gap-1 rounded-md border py-2 text-xs font-medium text-slate-700 ${
                    mine.includes(b.id) ? "border-amber-500 bg-amber-50" : "border-slate-200 bg-white"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: STATUS_HEX[b.status].fill }} />
                  {b.tray_code} {b.code}
                </button>
              ))}
          </div>
        )}

        {box && (
          <BoxPanel
            key={box.id}
            box={box}
            userId={user.id}
            isAdmin={isAdmin}
            canWrite={canWrite}
            mine={mine.includes(box.id)}
            onClose={leaveBox}
            onTaken={(s) => {
              setNotice(`Took out ${s.serial_from} to ${s.serial_to}.`);
              apiRequest<BoxDetail>(`/boxes/${box.id}`).then(setBox).catch(() => setBox(null));
              load();
            }}
          />
        )}
      </div>
    </section>
  );
}
