import type { BoxStatus, Unit3D } from "../../types";

export const STATUS_HEX: Record<BoxStatus, { fill: string; emissive: string; label: string }> = {
  EMPTY: { fill: "#c9e4f8", emissive: "#000000", label: "Empty" },
  OCCUPIED: { fill: "#1a6fd0", emissive: "#0b2a5b", label: "Occupied" },
  RESERVED: { fill: "#8b5cf6", emissive: "#4c1d95", label: "Reserved" },
  UNAVAILABLE: { fill: "#ef4444", emissive: "#7f1d1d", label: "Unavailable" },
};

export function getUnitStatus(u: Unit3D): BoxStatus {
  if (u.occupied_boxes > 0) return "OCCUPIED";
  if (u.reserved_boxes > 0) return "RESERVED";
  if (u.unavailable_boxes > 0) return "UNAVAILABLE";
  return "EMPTY";
}

export function detectWebGLSupport(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}
