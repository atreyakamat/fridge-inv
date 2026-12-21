import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, DoorOpen, Maximize2, RotateCcw, RefreshCw, X } from "lucide-react";
import { apiRequest } from "../../api/client";
import type { Box3D, BoxDetail, Fridge3D } from "../../types";
import { Freezer3DCanvas } from "./Freezer3DCanvas";

export function Corner3DWidget() {
  const location = useLocation();
  const navigate = useNavigate();

  // Hide the floating corner widget on pages that already embed a dedicated full/inline 3D panel
  const hasInline3D =
    location.pathname === "/" || location.pathname.startsWith("/storage-3d");

  const [open, setOpen] = useState(true);
  const [fridges, setFridges] = useState<Fridge3D[]>([]);
  const [selectedFridgeId, setSelectedFridgeId] = useState<number | null>(null);
  const [focusedUnitCode, setFocusedUnitCode] = useState<string | null>(null);
  const [focusedTrayNumber, setFocusedTrayNumber] = useState<number | null>(null);
  const [focusedBoxCode, setFocusedBoxCode] = useState<string | null>(null);
  const [doorOpen, setDoorOpen] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<Fridge3D[]>("/storage/overview-3d");
      setFridges(list);
      if (list.length > 0) {
        setSelectedFridgeId((prev) =>
          prev && list.some((f) => f.id === prev) ? prev : list[0].id
        );
      } else {
        setSelectedFridgeId(null);
      }
    } catch {
      setFridges([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasInline3D) loadData();
  }, [hasInline3D, loadData, location.pathname]);

  useEffect(() => {
    if (hasInline3D) return;
    const trayMatch = location.pathname.match(/^\/storage\/(\d+)\/units\/([A-E][1-5])\/trays\/T([1-4])/i);
    if (trayMatch) {
      setSelectedFridgeId(Number(trayMatch[1]));
      setFocusedUnitCode(trayMatch[2].toUpperCase());
      setFocusedTrayNumber(Number(trayMatch[3]));
      setFocusedBoxCode(null);
      return;
    }
    const unitMatch = location.pathname.match(/^\/storage\/(\d+)\/units\/([A-E][1-5])/i);
    if (unitMatch) {
      setSelectedFridgeId(Number(unitMatch[1]));
      setFocusedUnitCode(unitMatch[2].toUpperCase());
      setFocusedTrayNumber(null);
      setFocusedBoxCode(null);
      return;
    }
    const fridgeMatch = location.pathname.match(/^\/(?:storage|fridges)\/(\d+)/);
    if (fridgeMatch) {
      setSelectedFridgeId(Number(fridgeMatch[1]));
      setFocusedUnitCode(null);
      setFocusedTrayNumber(null);
      setFocusedBoxCode(null);
      return;
    }
    const boxMatch = location.pathname.match(/^\/boxes\/(\d+)/);
    if (boxMatch) {
      apiRequest<BoxDetail>(`/boxes/${boxMatch[1]}`)
        .then((b) => {
          setSelectedFridgeId(b.fridge_id);
          setFocusedUnitCode(b.unit_code);
          setFocusedTrayNumber(Number(b.tray_code.replace("T", "")) || null);
          setFocusedBoxCode(b.location_code);
        })
        .catch(() => {});
      return;
    }
    setFocusedUnitCode(null);
    setFocusedTrayNumber(null);
    setFocusedBoxCode(null);
  }, [hasInline3D, location.pathname]);

  if (hasInline3D) return null;

  const activeFridge = fridges.find((f) => f.id === selectedFridgeId) || fridges[0] || null;

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#142338] px-4 py-2.5 text-xs font-semibold text-white shadow-xl border border-white/10 hover:bg-[#1e324f]"
      >
        <Box className="h-4 w-4 text-teal-400" />
        3D View
        {activeFridge && (
          <span className="font-mono text-[10px] bg-teal-500/20 text-teal-200 px-1.5 py-0.5 rounded">
            {activeFridge.code}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="no-print fixed bottom-4 right-4 z-40 w-[300px] sm:w-[340px] rounded-2xl border border-slate-200/90 bg-white shadow-[0_14px_38px_-10px_rgba(15,23,42,0.28)] overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#142338] text-white">
        <div className="flex items-center gap-2 min-w-0">
          <Box className="h-3.5 w-3.5 text-teal-400 shrink-0" />
          <span className="text-xs font-semibold truncate">
            {focusedBoxCode
              ? focusedBoxCode
              : focusedUnitCode && activeFridge
              ? `${activeFridge.code} · ${focusedUnitCode}${focusedTrayNumber ? ` · T${focusedTrayNumber}` : ""}`
              : activeFridge
              ? `3D · ${activeFridge.name}`
              : "3D Freezer Blueprint"}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() =>
              navigate(
                activeFridge
                  ? `/storage-3d?fridge=${activeFridge.id}${focusedUnitCode ? `&unit=${focusedUnitCode}` : ""}`
                  : "/storage-3d"
              )
            }
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            title="Open full 3D Storage Explorer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setOpen(false)}
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            title="Minimize"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="h-[225px] w-full">
        <Freezer3DCanvas
          fridge={activeFridge}
          selectedUnitCode={focusedUnitCode}
          selectedTrayNumber={focusedTrayNumber}
          selectedBoxCode={focusedBoxCode}
          doorOpen={doorOpen}
          blueprint={!activeFridge}
          compact
          resetSignal={resetSignal}
          onSelectUnit={(unitCode) => {
            if (!activeFridge) return;
            navigate(`/storage/${activeFridge.id}/units/${unitCode}`);
          }}
          onSelectTray={(tNum) => setFocusedTrayNumber(tNum)}
          onSelectBox={(b: Box3D) => navigate(`/boxes/${b.id}`)}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-slate-200/80 bg-white">
        <div className="flex items-center gap-1 flex-wrap">
          {fridges.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setSelectedFridgeId(f.id);
                setFocusedUnitCode(null);
                setFocusedTrayNumber(null);
                setFocusedBoxCode(null);
              }}
              className={`rounded-md px-2 py-1 text-[10.5px] font-mono font-semibold ${
                activeFridge?.id === f.id
                  ? "bg-[#0D9488] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {f.code}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {!focusedUnitCode && (
            <button
              type="button"
              onClick={() => setDoorOpen((v) => !v)}
              title="Open / close door"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <DoorOpen className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            title="Refresh"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setResetSignal((n) => n + 1)}
            title="Reset camera"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
