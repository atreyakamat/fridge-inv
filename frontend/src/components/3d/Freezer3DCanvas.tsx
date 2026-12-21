import React, { Component, Suspense, useEffect, useState } from "react";
import { Loader2, Grid3X3 } from "lucide-react";
import type { Scene3DProps } from "./FreezerScene3D";
import { detectWebGLSupport, getUnitStatus } from "./utils";

const LazyFreezerScene3D = React.lazy(() => import("./FreezerScene3D"));

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function Fallback2DGrid({ fridge, selectedUnitCode, onSelectUnit, blueprint }: Scene3DProps) {
  if (blueprint || !fridge) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#142338] text-slate-200 p-4">
        <div className="grid grid-cols-5 gap-1.5 max-w-[200px] w-full">
          {Array.from({ length: 25 }).map((_, i) => (
            <div key={i} className="aspect-square rounded border border-teal-400/40 bg-teal-500/15" />
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-300 text-center">
          5×5 Freezer Layout (25 units · 100 trays · 400 boxes)
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col justify-center bg-[#EEF3F8] p-4 overflow-auto">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
          <Grid3X3 className="h-3 w-3" /> 2D Fallback ({fridge.code})
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {fridge.units.map((u) => {
          const st = getUnitStatus(u);
          const color =
            selectedUnitCode === u.code
              ? "bg-[#0D9488] text-white border-[#0D9488]"
              : st === "OCCUPIED"
              ? "bg-emerald-100 text-emerald-900 border-emerald-300"
              : st === "RESERVED"
              ? "bg-blue-100 text-blue-900 border-blue-300"
              : st === "UNAVAILABLE"
              ? "bg-red-100 text-red-900 border-red-300"
              : "bg-white text-slate-600 border-slate-200";
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => onSelectUnit?.(u.code)}
              className={`rounded border px-1 py-2 text-[10px] font-mono font-bold ${color}`}
            >
              {u.code}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Freezer3DCanvas(props: Scene3DProps) {
  const [webglOk, setWebglOk] = useState<boolean>(true);

  useEffect(() => {
    setWebglOk(detectWebGLSupport());
  }, []);

  if (!webglOk) {
    return <Fallback2DGrid {...props} />;
  }

  return (
    <WebGLErrorBoundary fallback={<Fallback2DGrid {...props} />}>
      <Suspense
        fallback={
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#eef3f8] text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#0D9488] mb-2" />
            <span className="text-xs">Loading interactive 3D view...</span>
          </div>
        }
      >
        <LazyFreezerScene3D {...props} />
      </Suspense>
    </WebGLErrorBoundary>
  );
}
