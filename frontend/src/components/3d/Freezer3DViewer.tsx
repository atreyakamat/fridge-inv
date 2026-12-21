import { useEffect, useRef, useState } from "react";
import type { Box3D, BoxStatus, Fridge3D, Unit3D } from "../../types";

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Pt2 {
  x: number;
  y: number;
  z: number;
}

interface HitRegion {
  poly: { x: number; y: number }[];
  z: number;
  kind: "unit" | "box";
  unit: Unit3D;
  box?: Box3D;
  fridge: Fridge3D;
}

interface HoverInfo {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  status: BoxStatus;
  detail: string;
}

const STATUS_COLORS: Record<
  BoxStatus,
  { top: string; front: string; side: string; stroke: string; label: string }
> = {
  EMPTY: {
    top: "#e2e8f0",
    front: "#cbd5e1",
    side: "#94a3b8",
    stroke: "#64748b",
    label: "Empty",
  },
  OCCUPIED: {
    top: "#34d399",
    front: "#10b981",
    side: "#059669",
    stroke: "#047857",
    label: "Occupied",
  },
  RESERVED: {
    top: "#60a5fa",
    front: "#3b82f6",
    side: "#2563eb",
    stroke: "#1d4ed8",
    label: "Reserved",
  },
  UNAVAILABLE: {
    top: "#f87171",
    front: "#ef4444",
    side: "#dc2626",
    stroke: "#b91c1c",
    label: "Unavailable",
  },
};

function statusOfUnit(u: Unit3D): BoxStatus {
  if (u.occupied_boxes > 0) return "OCCUPIED";
  if (u.reserved_boxes > 0) return "RESERVED";
  if (u.unavailable_boxes > 0) return "UNAVAILABLE";
  return "EMPTY";
}

function pointInPoly(px: number, py: number, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x,
      yi = poly[i].y;
    const xj = poly[j].x,
      yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function drawQuad(
  ctx: CanvasRenderingContext2D,
  pts: Pt2[],
  fill: string,
  stroke?: string,
  lineWidth = 0.75,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export interface Freezer3DViewerProps {
  fridge: Fridge3D | null;
  focusedUnitCode?: string | null;
  focusedBoxCode?: string | null;
  doorOpen: boolean;
  yaw: number;
  pitch: number;
  zoom: number;
  onCameraChange: (next: { yaw?: number; pitch?: number; zoom?: number }) => void;
  onSelectUnit?: (fridgeId: number, unitCode: string) => void;
  onSelectBox?: (boxId: number) => void;
  blueprint?: boolean;
  compact?: boolean;
}

export function Freezer3DViewer({
  fridge,
  focusedUnitCode,
  focusedBoxCode,
  doorOpen,
  yaw,
  pitch,
  zoom,
  onCameraChange,
  onSelectUnit,
  onSelectBox,
  blueprint = false,
  compact = false,
}: Freezer3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<HitRegion[]>([]);
  const draggingRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const doorAngleRef = useRef(doorOpen ? 1.15 : 0);
  const animRef = useRef<number | null>(null);

  const [size, setSize] = useState({ w: 320, h: 240 });
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(180, Math.floor(entry.contentRect.width));
        const h = Math.max(160, Math.floor(entry.contentRect.height));
        setSize({ w, h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const targetDoor = doorOpen ? 1.18 : 0;

    const renderFrame = (time: number) => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Smoothly animate glass door open/close
      const diff = targetDoor - doorAngleRef.current;
      if (Math.abs(diff) > 0.005) {
        doorAngleRef.current += diff * 0.16;
      } else {
        doorAngleRef.current = targetDoor;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size.w * dpr;
      canvas.height = size.h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Subtle radial studio backdrop
      const grad = ctx.createRadialGradient(
        size.w * 0.5,
        size.h * 0.42,
        10,
        size.w * 0.5,
        size.h * 0.5,
        Math.max(size.w, size.h) * 0.72
      );
      if (blueprint) {
        grad.addColorStop(0, "#1c314f");
        grad.addColorStop(1, "#0f1e33");
      } else {
        grad.addColorStop(0, "#f8fafc");
        grad.addColorStop(1, "#e8eef5");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size.w, size.h);

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const baseScale = Math.min(size.w, size.h) * 0.255 * zoom;
      const camDist = 7.4;

      const project = (v: Vec3): Pt2 => {
        // Rotate around Y (yaw) then X (pitch)
        const x1 = v.x * cosY - v.z * sinY;
        const z1 = v.x * sinY + v.z * cosY;
        const y2 = v.y * cosP - z1 * sinP;
        const z2 = v.y * sinP + z1 * cosP;
        const persp = camDist / (camDist - z2);
        return {
          x: size.w * 0.5 + x1 * baseScale * persp,
          y: size.h * 0.52 - y2 * baseScale * persp,
          z: z2,
        };
      };

      // Queue of faces sorted back-to-front (painter's algorithm)
      const faces: {
        pts: Pt2[];
        z: number;
        fill: string;
        stroke?: string;
        lw?: number;
        alpha?: number;
        hit?: Omit<HitRegion, "poly" | "z">;
      }[] = [];

      const pushBox = (
        cx: number,
        cy: number,
        cz: number,
        sx: number,
        sy: number,
        sz: number,
        colors: { top: string; front: string; side: string; back?: string; bottom?: string; stroke?: string },
        opts?: { alpha?: number; lw?: number; hit?: Omit<HitRegion, "poly" | "z"> }
      ) => {
        const hx = sx / 2,
          hy = sy / 2,
          hz = sz / 2;
        const v: Pt2[] = [
          project({ x: cx - hx, y: cy - hy, z: cz - hz }), // 0 back-bottom-left
          project({ x: cx + hx, y: cy - hy, z: cz - hz }), // 1 back-bottom-right
          project({ x: cx + hx, y: cy + hy, z: cz - hz }), // 2 back-top-right
          project({ x: cx - hx, y: cy + hy, z: cz - hz }), // 3 back-top-left
          project({ x: cx - hx, y: cy - hy, z: cz + hz }), // 4 front-bottom-left
          project({ x: cx + hx, y: cy - hy, z: cz + hz }), // 5 front-bottom-right
          project({ x: cx + hx, y: cy + hy, z: cz + hz }), // 6 front-top-right
          project({ x: cx - hx, y: cy + hy, z: cz + hz }), // 7 front-top-left
        ];
        const defs: { idx: number[]; fill: string }[] = [
          { idx: [4, 5, 6, 7], fill: colors.front }, // front
          { idx: [0, 1, 2, 3], fill: colors.back || colors.side }, // back
          { idx: [5, 1, 2, 6], fill: colors.side }, // right
          { idx: [0, 4, 7, 3], fill: colors.side }, // left
          { idx: [3, 2, 6, 7], fill: colors.top }, // top
          { idx: [0, 1, 5, 4], fill: colors.bottom || colors.side }, // bottom
        ];
        for (const d of defs) {
          const pts = d.idx.map((i) => v[i]);
          // Back-face culling check in screen space (except translucent blueprint)
          const avgZ = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
          faces.push({
            pts,
            z: avgZ,
            fill: d.fill,
            stroke: colors.stroke,
            lw: opts?.lw ?? 0.7,
            alpha: opts?.alpha ?? 1,
            hit: opts?.hit,
          });
        }
      };

      // Floor grid
      const gridY = -1.62;
      ctx.save();
      ctx.strokeStyle = blueprint ? "rgba(148,163,184,0.16)" : "rgba(100,116,139,0.18)";
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        const a = project({ x: i * 0.65, y: gridY, z: -1.8 });
        const b = project({ x: i * 0.65, y: gridY, z: 1.8 });
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        const c = project({ x: -1.95, y: gridY, z: i * 0.6 });
        const d = project({ x: 1.95, y: gridY, z: i * 0.6 });
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      }
      ctx.restore();

      const focusedUnit =
        fridge && focusedUnitCode ? fridge.units.find((u) => u.code === focusedUnitCode) : null;

      if (focusedUnit && fridge) {
        // UNIT DRILL-IN 3D VIEW: Show all 4 stacked trays × 4 individual sample boxes!
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.006);

        // Cabinet outer frame around the zoomed unit
        pushBox(0, 0, -0.58, 2.35, 2.65, 0.14, {
          top: "#1e293b",
          front: "#0f172a",
          side: "#142338",
          stroke: "#334155",
        });

        for (let tNum = 1; tNum <= 4; tNum++) {
          const ty = 0.9 - (tNum - 1) * 0.6;
          // Tray steel shelf platform
          pushBox(
            0,
            ty - 0.16,
            0.05,
            2.12,
            0.06,
            0.95,
            {
              top: "#cbd5e1",
              front: "#94a3b8",
              side: "#64748b",
              stroke: "#475569",
            },
            { lw: 0.6 }
          );

          const trayBoxes = focusedUnit.boxes
            .filter((b) => b.tray_number === tNum)
            .sort((a, b) => a.box_number - b.box_number);

          for (const b of trayBoxes) {
            const bx = -0.72 + (b.box_number - 1) * 0.48;
            const isFocusedBox = focusedBoxCode && b.location_code === focusedBoxCode;
            const isHovered = hoveredKey === b.location_code;
            const c = STATUS_COLORS[b.status] || STATUS_COLORS.EMPTY;
            const popZ = isFocusedBox ? 0.28 + pulse * 0.06 : isHovered ? 0.2 : 0.06;

            pushBox(
              bx,
              ty + 0.02,
              popZ,
              0.38,
              0.27,
              0.56,
              isFocusedBox
                ? {
                    top: "#5eead4",
                    front: "#14b8a6",
                    side: "#0f766e",
                    stroke: "#fef08a",
                  }
                : {
                    top: c.top,
                    front: c.front,
                    side: c.side,
                    stroke: isHovered ? "#0f172a" : c.stroke,
                  },
              {
                lw: isFocusedBox ? 1.8 : isHovered ? 1.3 : 0.7,
                hit: { kind: "box", unit: focusedUnit, box: b, fridge },
              }
            );
          }
        }
      } else {
        // FULL FRIDGE 3D CABINET VIEW (25 units in 5x5 grid)
        // Base compressor plinth
        pushBox(0, -1.46, -0.05, 2.34, 0.22, 1.32, {
          top: "#334155",
          front: "#0f172a",
          side: "#1e293b",
          stroke: "#0f172a",
        });

        // Back wall
        pushBox(0, 0.05, -0.62, 2.34, 2.86, 0.14, {
          top: "#1e293b",
          front: "#0f172a",
          side: "#142338",
          stroke: "#334155",
        });

        // Left & Right cabinet insulated walls
        pushBox(-1.11, 0.05, -0.02, 0.12, 2.86, 1.12, {
          top: "#334155",
          front: "#1e293b",
          side: "#142338",
          stroke: "#0f172a",
        });
        pushBox(1.11, 0.05, -0.02, 0.12, 2.86, 1.12, {
          top: "#334155",
          front: "#1e293b",
          side: "#142338",
          stroke: "#0f172a",
        });

        // Top cap + LabVault teal status LED strip
        pushBox(0, 1.48, -0.02, 2.34, 0.16, 1.24, {
          top: "#475569",
          front: "#142338",
          side: "#1e293b",
          stroke: "#0f172a",
        });
        pushBox(0, 1.48, 0.61, 0.62, 0.04, 0.02, {
          top: "#5eead4",
          front: "#14b8a6",
          side: "#0d9488",
          stroke: "#0f766e",
        });

        // 5x5 Units inside the freezer cavity
        const rows = ["A", "B", "C", "D", "E"];
        const unitByCode = new Map(fridge?.units.map((u) => [u.code, u]) || []);

        for (let r = 0; r < 5; r++) {
          for (let col = 0; col < 5; col++) {
            const code = `${rows[r]}${col + 1}`;
            const u = unitByCode.get(code);
            const ux = -0.82 + col * 0.41;
            const uy = 1.02 - r * 0.51;

            if (blueprint || !u) {
              pushBox(
                ux,
                uy,
                -0.02,
                0.35,
                0.42,
                0.76,
                {
                  top: "#38bdf8",
                  front: "#0d9488",
                  side: "#0f766e",
                  stroke: "#5eead4",
                },
                { alpha: 0.24, lw: 0.7 }
              );
            } else {
              const st = statusOfUnit(u);
              const c = STATUS_COLORS[st];
              const isHovered = hoveredKey === u.code;
              const isFocused = focusedUnitCode === u.code;
              const popZ = isHovered || isFocused ? 0.18 : 0.02;

              pushBox(
                ux,
                uy,
                popZ,
                0.34,
                0.4,
                0.78,
                {
                  top: c.top,
                  front: c.front,
                  side: c.side,
                  stroke: isHovered || isFocused ? "#0f172a" : c.stroke,
                },
                {
                  alpha: st === "EMPTY" ? 0.72 : 0.96,
                  lw: isHovered || isFocused ? 1.4 : 0.65,
                  hit: { kind: "unit", unit: u, fridge: fridge! },
                }
              );
            }
          }
        }

        // Translucent hinged glass door (rotates outward around left hinge x = -1.14, z = 0.57)
        const angle = doorAngleRef.current;
        const hingeX = -1.14;
        const hingeZ = 0.56;
        const dw = 2.28;
        const rotateDoor = (lx: number, ly: number): Pt2 => {
          const rx = hingeX + lx * Math.cos(angle);
          const rz = hingeZ + lx * Math.sin(angle);
          return project({ x: rx, y: ly, z: rz });
        };
        const dPts = [
          rotateDoor(0, -1.36),
          rotateDoor(dw, -1.36),
          rotateDoor(dw, 1.4),
          rotateDoor(0, 1.4),
        ];
        const avgZ = (dPts[0].z + dPts[1].z + dPts[2].z + dPts[3].z) / 4;
        faces.push({
          pts: dPts,
          z: avgZ,
          fill: blueprint ? "rgba(94, 234, 212, 0.07)" : "rgba(186, 230, 253, 0.18)",
          stroke: blueprint ? "rgba(94, 234, 212, 0.55)" : "rgba(20, 35, 56, 0.45)",
          lw: 2,
          alpha: 1,
        });
        // Door handle bar
        const h1 = rotateDoor(dw - 0.14, -0.35);
        const h2 = rotateDoor(dw - 0.14, 0.45);
        faces.push({
          pts: [
            { x: h1.x - 2, y: h1.y, z: h1.z + 0.02 },
            { x: h1.x + 2, y: h1.y, z: h1.z + 0.02 },
            { x: h2.x + 2, y: h2.y, z: h2.z + 0.02 },
            { x: h2.x - 2, y: h2.y, z: h2.z + 0.02 },
          ],
          z: Math.max(h1.z, h2.z) + 0.05,
          fill: "#0f172a",
          alpha: 0.78,
        });
      }

      // Sort back to front
      faces.sort((a, b) => a.z - b.z);

      const hits: HitRegion[] = [];
      for (const f of faces) {
        drawQuad(ctx, f.pts, f.fill, f.stroke, f.lw, f.alpha);
        if (f.hit) {
          hits.push({ poly: f.pts.map((p) => ({ x: p.x, y: p.y })), z: f.z, ...f.hit });
        }
      }
      hitsRef.current = hits;

      // Subtle floating label badge on canvas
      if (!compact) {
        ctx.save();
        ctx.font = "600 11px Inter, system-ui, sans-serif";
        ctx.fillStyle = blueprint ? "rgba(226,232,240,0.85)" : "rgba(15,23,42,0.65)";
        const caption = focusedUnit
          ? `${fridge?.code} · Unit ${focusedUnit.code} (4 Trays × 4 Boxes)`
          : blueprint
          ? "3D Freezer Blueprint · 5×5 Units · 4 Trays · 4 Boxes"
          : fridge
          ? `${fridge.code} — ${fridge.name} (${fridge.occupied_boxes}/${fridge.total_boxes} occupied)`
          : "";
        if (caption) ctx.fillText(caption, 12, size.h - 12);
        ctx.restore();
      }

      // Keep animating smoothly while door moves or focused box pulses
      if (Math.abs(targetDoor - doorAngleRef.current) > 0.005 || Boolean(focusedBoxCode)) {
        animRef.current = window.requestAnimationFrame(renderFrame);
      }
    };

    animRef.current = window.requestAnimationFrame(renderFrame);
    return () => {
      active = false;
      if (animRef.current !== null) window.cancelAnimationFrame(animRef.current);
    };
  }, [fridge, focusedUnitCode, focusedBoxCode, doorOpen, yaw, pitch, zoom, size, blueprint, hoveredKey, compact]);

  const pickHit = (clientX: number, clientY: number): HitRegion | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    // Iterate front-to-back
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      if (pointInPoly(px, py, hits[i].poly)) {
        return hits[i];
      }
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = { x: e.clientX, y: e.clientY, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = draggingRef.current;
    if (d) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true;
      d.x = e.clientX;
      d.y = e.clientY;
      onCameraChange({
        yaw: yaw + dx * 0.011,
        pitch: Math.max(-0.65, Math.min(0.85, pitch + dy * 0.009)),
      });
      setHover(null);
      return;
    }

    const hit = pickHit(e.clientX, e.clientY);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (hit && rect) {
      const rx = e.clientX - rect.left;
      const ry = e.clientY - rect.top;
      if (hit.kind === "box" && hit.box) {
        setHoveredKey(hit.box.location_code);
        setHover({
          x: rx,
          y: ry,
          title: hit.box.location_code,
          subtitle: `Tray ${hit.box.tray_code} · Box ${hit.box.code}`,
          status: hit.box.status,
          detail:
            hit.box.owners.length > 0
              ? `${hit.box.active_batch_count} batch(es) · ${hit.box.owners.join(", ")}`
              : `${hit.box.active_batch_count} batch(es) · Unassigned`,
        });
      } else {
        const st = statusOfUnit(hit.unit);
        setHoveredKey(hit.unit.code);
        setHover({
          x: rx,
          y: ry,
          title: `${hit.fridge.code} — Unit ${hit.unit.code}`,
          subtitle: `${hit.unit.occupied_trays}/4 trays occupied`,
          status: st,
          detail: `${hit.unit.occupied_boxes} occ · ${hit.unit.empty_boxes} empty · ${hit.unit.reserved_boxes} res`,
        });
      }
    } else {
      setHoveredKey(null);
      setHover(null);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = draggingRef.current;
    draggingRef.current = null;
    if (d && !d.moved) {
      const hit = pickHit(e.clientX, e.clientY);
      if (hit) {
        if (hit.kind === "box" && hit.box && onSelectBox) {
          onSelectBox(hit.box.id);
        } else if (hit.kind === "unit" && onSelectUnit) {
          onSelectUnit(hit.fridge.id, hit.unit.code);
        }
      }
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const next = Math.max(0.7, Math.min(2.1, zoom - e.deltaY * 0.0012));
    onCameraChange({ zoom: next });
  };

  return (
    <div ref={containerRef} className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          draggingRef.current = null;
          setHover(null);
          setHoveredKey(null);
        }}
        onWheel={onWheel}
        className={`w-full h-full block touch-none ${hover ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
      />

      {hover && (
        <div
          className="pointer-events-none absolute z-20 rounded-lg border border-slate-200 bg-white/95 backdrop-blur-xs px-2.5 py-2 shadow-lg text-[11px] max-w-[210px]"
          style={{
            left: Math.min(hover.x + 12, size.w - 190),
            top: Math.max(8, hover.y - 54),
          }}
        >
          <p className="font-mono font-bold text-slate-900">{hover.title}</p>
          <p className="text-slate-600">{hover.subtitle}</p>
          <p className="text-slate-500 mt-0.5 truncate">{hover.detail}</p>
        </div>
      )}
    </div>
  );
}
