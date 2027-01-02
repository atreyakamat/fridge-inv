import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Maximize2, RotateCcw } from "lucide-react";
import { apiRequest } from "../../api/client";
import type { Fridge3D } from "../../types";
import { Freezer3DCanvas } from "./Freezer3DCanvas";

const chip = "shrink-0 rounded-full border px-3 py-1.5 text-sm";
const button = "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700";

/** The fridge on the home screen: turn it, tap a unit to pull it out, tap a box to open it. */
export function HomeFridge3D() {
  const navigate = useNavigate();
  const [fridges, setFridges] = useState<Fridge3D[]>([]);
  const [fridgeId, setFridgeId] = useState<number | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [tray, setTray] = useState<number | null>(null);
  const [reset, setReset] = useState(0);

  useEffect(() => {
    apiRequest<Fridge3D[]>("/storage/overview-3d")
      .then(setFridges)
      .catch(() => setFridges([]));
  }, []);

  const fridge = fridges.find((f) => f.id === fridgeId) ?? fridges[0];
  if (!fridge) return null;

  const showWholeFridge = () => {
    setUnit(null);
    setTray(null);
    setReset((n) => n + 1);
  };

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700">{fridge.name} in 3D</h2>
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
                showWholeFridge();
              }}
              className={`${chip} ${f.id === fridge.id ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="h-[380px]">
          <Freezer3DCanvas
            fridge={fridge}
            selectedUnitCode={unit}
            selectedTrayNumber={tray}
            selectedBoxCode={null}
            doorOpen
            compact
            resetSignal={reset}
            onSelectUnit={(code) => {
              setUnit(code);
              setTray(null);
            }}
            onSelectTray={setTray}
            onSelectBox={(b) => navigate(`/boxes/${b.id}`)}
          />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
          <p className="text-xs text-slate-500">
            {unit ? `Unit ${unit}. Tap a box to open it.` : "Drag to turn. Tap a unit to look inside."}
          </p>
          <button type="button" onClick={showWholeFridge} className={button}>
            <RotateCcw className="h-3.5 w-3.5" /> {unit ? "Back" : "Reset"}
          </button>
        </div>
      </div>
    </section>
  );
}
