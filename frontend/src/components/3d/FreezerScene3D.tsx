import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Box3D, Fridge3D, Unit3D } from "../../types";
import { STATUS_HEX, getUnitStatus } from "./utils";

export interface Scene3DProps {
  fridge: Fridge3D | null;
  selectedUnitCode?: string | null;
  selectedTrayNumber?: number | null;
  selectedBoxCode?: string | null;
  doorOpen?: boolean;
  blueprint?: boolean;
  compact?: boolean;
  resetSignal?: number;
  onSelectUnit?: (unitCode: string) => void;
  onSelectTray?: (trayNumber: number) => void;
  onSelectBox?: (box: Box3D) => void;
  /** Boxes the signed-in person looks after; they get an amber marker. */
  mineBoxIds?: number[];
  onDoorClick?: () => void;
}

const ROWS = ["A", "B", "C", "D", "E"];

function CameraRig({
  controlsRef,
  targetPos,
  targetLookAt,
  resetSignal,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  targetPos: [number, number, number];
  targetLookAt: [number, number, number];
  resetSignal: number;
}) {
  const { camera } = useThree();
  const isTransitioning = useRef(true);
  const desiredPos = useMemo(() => new THREE.Vector3(...targetPos), [targetPos[0], targetPos[1], targetPos[2]]);
  const desiredLook = useMemo(
    () => new THREE.Vector3(...targetLookAt),
    [targetLookAt[0], targetLookAt[1], targetLookAt[2]]
  );

  useEffect(() => {
    isTransitioning.current = true;
  }, [desiredPos, desiredLook, resetSignal]);

  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;
    const step = Math.min(1, delta * 5.2);
    camera.position.lerp(desiredPos, step);
    controlsRef.current.target.lerp(desiredLook, step);
    controlsRef.current.update();
    if (
      camera.position.distanceTo(desiredPos) < 0.03 &&
      controlsRef.current.target.distanceTo(desiredLook) < 0.03
    ) {
      isTransitioning.current = false;
    }
  });

  return null;
}

function CabinetShell({
  doorOpen,
  blueprint,
  onDoorClick,
}: {
  doorOpen: boolean;
  blueprint: boolean;
  onDoorClick?: () => void;
}) {
  const doorPivotRef = useRef<THREE.Group>(null);
  const targetRot = doorOpen ? -1.85 : 0;

  useFrame((_, delta) => {
    if (!doorPivotRef.current) return;
    doorPivotRef.current.rotation.y = THREE.MathUtils.lerp(
      doorPivotRef.current.rotation.y,
      targetRot,
      Math.min(1, delta * 5.5)
    );
  });

  const frameColor = blueprint ? "#2e4b70" : "#1f2e42";
  const shellColor = blueprint ? "#243f61" : "#dce3ec";
  const innerColor = blueprint ? "#13263d" : "#eef2f6";

  return (
    <group>
      {/* Floor plinth / compressor base */}
      <RoundedBox args={[3.4, 0.36, 1.9]} radius={0.04} position={[0, -2.28, -0.05]} receiveShadow castShadow>
        <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.35} />
      </RoundedBox>
      {/* Small ventilation grille bars */}
      {[-0.9, -0.45, 0, 0.45, 0.9].map((x) => (
        <mesh key={x} position={[x, -2.28, 0.91]}>
          <boxGeometry args={[0.32, 0.12, 0.02]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
      ))}

      {/* Back insulated wall */}
      <mesh position={[0, 0.08, -0.92]} receiveShadow castShadow>
        <boxGeometry args={[3.4, 4.38, 0.16]} />
        <meshStandardMaterial color={innerColor} roughness={0.55} metalness={0.15} />
      </mesh>
      {/* Outer back shell accent */}
      <mesh position={[0, 0.08, -1.01]}>
        <boxGeometry args={[3.42, 4.4, 0.04]} />
        <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.4} />
      </mesh>

      {/* Left wall */}
      <mesh position={[-1.62, 0.08, -0.02]} receiveShadow castShadow>
        <boxGeometry args={[0.16, 4.38, 1.82]} />
        <meshStandardMaterial color={shellColor} roughness={0.4} metalness={0.25} />
      </mesh>
      {/* Right wall */}
      <mesh position={[1.62, 0.08, -0.02]} receiveShadow castShadow>
        <boxGeometry args={[0.16, 4.38, 1.82]} />
        <meshStandardMaterial color={shellColor} roughness={0.4} metalness={0.25} />
      </mesh>

      {/* Top insulated cap */}
      <RoundedBox args={[3.44, 0.28, 1.94]} radius={0.04} position={[0, 2.34, -0.02]} castShadow receiveShadow>
        <meshStandardMaterial color={frameColor} roughness={0.45} metalness={0.35} />
      </RoundedBox>
      {/* Recessed LabVault teal status LED strip */}
      <mesh position={[0, 2.34, 0.96]}>
        <boxGeometry args={[1.15, 0.05, 0.02]} />
        <meshStandardMaterial color="#14b8a6" emissive="#0d9488" emissiveIntensity={1.6} />
      </mesh>

      {/* Hinged translucent glass door (pivot on left front corner) */}
      <group ref={doorPivotRef} position={[-1.68, 0.08, 0.9]}>
        {/* Frame edges */}
        <mesh position={[1.68, 2.12, 0]}>
          <boxGeometry args={[3.36, 0.14, 0.08]} />
          <meshStandardMaterial color={frameColor} metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[1.68, -2.12, 0]}>
          <boxGeometry args={[3.36, 0.14, 0.08]} />
          <meshStandardMaterial color={frameColor} metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[0.07, 0, 0]}>
          <boxGeometry args={[0.14, 4.38, 0.08]} />
          <meshStandardMaterial color={frameColor} metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[3.29, 0, 0]}>
          <boxGeometry args={[0.14, 4.38, 0.08]} />
          <meshStandardMaterial color={frameColor} metalness={0.4} roughness={0.4} />
        </mesh>
        {/* Translucent glass pane */}
        <mesh
          position={[1.68, 0, 0]}
          onClick={
            onDoorClick && !doorOpen
              ? (e) => {
                  e.stopPropagation();
                  onDoorClick();
                }
              : undefined
          }
        >
          <boxGeometry args={[3.1, 4.12, 0.03]} />
          <meshPhysicalMaterial
            color={blueprint ? "#5eead4" : "#e0f2fe"}
            transparent
            opacity={blueprint ? 0.08 : 0.16}
            roughness={0.08}
            metalness={0.1}
            depthWrite={false}
          />
        </mesh>
        {/* Stainless vertical handle */}
        <mesh position={[3.16, 0.15, 0.12]}>
          <cylinderGeometry args={[0.04, 0.04, 1.35, 16]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
        </mesh>
      </group>
    </group>
  );
}

function UnitCompartment({
  unit,
  position,
  isSelected,
  isHovered,
  compact,
  mine,
  onHover,
  onClick,
}: {
  mine: boolean;
  unit: Unit3D;
  position: [number, number, number];
  isSelected: boolean;
  isHovered: boolean;
  compact: boolean;
  onHover: (code: string | null) => void;
  onClick: () => void;
}) {
  const st = getUnitStatus(unit);
  const pal = STATUS_HEX[st];
  const groupRef = useRef<THREE.Group>(null);
  const targetZ = isSelected ? 0.34 : isHovered ? 0.2 : 0.0;

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.position.z = THREE.MathUtils.lerp(
      groupRef.current.position.z,
      position[2] + targetZ,
      Math.min(1, delta * 9)
    );
  });

  return (
    <group ref={groupRef} position={position}>
      <RoundedBox
        args={[0.52, 0.68, 1.24]}
        radius={0.03}
        castShadow
        receiveShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(unit.code);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHover(null);
          document.body.style.cursor = "auto";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        <meshStandardMaterial
          color={isSelected ? "#0d9488" : pal.fill}
          emissive={isSelected ? "#0f766e" : isHovered ? pal.emissive : "#000000"}
          emissiveIntensity={isSelected ? 0.35 : isHovered ? 0.25 : 0}
          roughness={st === "EMPTY" ? 0.62 : 0.38}
          metalness={0.12}
          transparent={st === "EMPTY" && !isSelected && !isHovered}
          opacity={st === "EMPTY" && !isSelected && !isHovered ? 0.66 : 0.96}
        />
      </RoundedBox>

      {mine && (
        <mesh position={[0, 0.24, 0.635]}>
          <boxGeometry args={[0.16, 0.07, 0.02]} />
          <meshStandardMaterial color="#f59e0b" emissive="#b45309" emissiveIntensity={0.6} />
        </mesh>
      )}

      {/* Crisp front handle lip */}
      <mesh position={[0, -0.22, 0.63]}>
        <boxGeometry args={[0.26, 0.04, 0.04]} />
        <meshStandardMaterial color={isSelected ? "#fef08a" : "#334155"} roughness={0.4} metalness={0.6} />
      </mesh>

      {/* Subtle unit code label */}
      {!compact && (isHovered || isSelected || st !== "EMPTY") && (
        <Html position={[0, 0.08, 0.66]} center distanceFactor={8} zIndexRange={[10, 0]}>
          <div
            className={`pointer-events-none select-none rounded px-1.5 py-0.5 text-[10px] font-mono font-bold shadow-xs whitespace-nowrap ${
              isSelected
                ? "bg-[#0D9488] text-white"
                : "bg-white/92 text-slate-900 border border-slate-300/80"
            }`}
          >
            {unit.code}
            {unit.occupied_boxes > 0 ? ` (${unit.occupied_trays}/4)` : ""}
          </div>
        </Html>
      )}
    </group>
  );
}

/** A picked box slides forward out of its tray. */
function Slide({ out, position, children }: { out: boolean; position: [number, number, number]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.position.z = THREE.MathUtils.lerp(ref.current.position.z, position[2] + (out ? 0.5 : 0), Math.min(1, delta * 8));
  });
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  );
}

function UnitRackDrilldown({
  unit,
  selectedTrayNumber,
  selectedBoxCode,
  compact,
  onSelectTray,
  onSelectBox,
  onHoverInfo,
  mineBoxIds,
}: {
  mineBoxIds: number[];
  unit: Unit3D;
  selectedTrayNumber?: number | null;
  selectedBoxCode?: string | null;
  compact: boolean;
  onSelectTray?: (trayNumber: number) => void;
  onSelectBox?: (box: Box3D) => void;
  onHoverInfo: (label: string | null) => void;
}) {
  return (
    <group position={[0, 0, 0]}>
      {/* Rack rear steel upright */}
      <mesh position={[0, 0, -0.82]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 3.65, 0.14]} />
        <meshStandardMaterial color="#1f2e42" roughness={0.5} metalness={0.4} />
      </mesh>
      {/* Left/Right rack rails */}
      <mesh position={[-1.54, 0, -0.05]}>
        <boxGeometry args={[0.08, 3.65, 1.48]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.55} />
      </mesh>
      <mesh position={[1.54, 0, -0.05]}>
        <boxGeometry args={[0.08, 3.65, 1.48]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.55} />
      </mesh>

      {[1, 2, 3, 4].map((tNum) => {
        const y = 1.24 - (tNum - 1) * 0.84;
        const isTraySelected = selectedTrayNumber === tNum;
        const trayBoxes = unit.boxes
          .filter((b) => b.tray_number === tNum)
          .sort((a, b) => a.box_number - b.box_number);

        return (
          <TrayShelf
            key={tNum}
            trayNumber={tNum}
            y={y}
            isSelected={isTraySelected}
            boxes={trayBoxes}
            selectedBoxCode={selectedBoxCode}
            mineBoxIds={mineBoxIds}
            compact={compact}
            onSelectTray={() => onSelectTray?.(tNum)}
            onSelectBox={onSelectBox}
            onHoverInfo={onHoverInfo}
          />
        );
      })}
    </group>
  );
}

function TrayShelf({
  trayNumber,
  y,
  isSelected,
  boxes,
  selectedBoxCode,
  compact,
  onSelectTray,
  onSelectBox,
  onHoverInfo,
  mineBoxIds,
}: {
  mineBoxIds: number[];
  trayNumber: number;
  y: number;
  isSelected: boolean;
  boxes: Box3D[];
  selectedBoxCode?: string | null;
  compact: boolean;
  onSelectTray: () => void;
  onSelectBox?: (box: Box3D) => void;
  onHoverInfo: (label: string | null) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const targetZ = isSelected ? 0.52 : 0;

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.position.z = THREE.MathUtils.lerp(
      ref.current.position.z,
      targetZ,
      Math.min(1, delta * 7)
    );
  });

  return (
    <group ref={ref} position={[0, y, 0]}>
      {/* Stainless tray deck */}
      <RoundedBox
        args={[2.92, 0.08, 1.38]}
        radius={0.015}
        position={[0, -0.22, 0]}
        receiveShadow
        castShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelectTray();
        }}
      >
        <meshStandardMaterial
          color={isSelected ? "#0d9488" : "#94a3b8"}
          roughness={0.35}
          metalness={0.65}
        />
      </RoundedBox>

      {/* Tray label T1..T4 */}
      {!compact && (
        <Html position={[-1.72, -0.05, 0.45]} center zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={onSelectTray}
            className={`rounded-md px-2 py-0.5 text-[11px] font-mono font-bold shadow-xs border transition-colors ${
              isSelected
                ? "bg-[#0D9488] text-white border-[#0D9488]"
                : "bg-white text-slate-800 border-slate-300 hover:border-teal-500"
            }`}
          >
            T{trayNumber}
          </button>
        </Html>
      )}

      {/* 4 Sample Boxes B1..B4 */}
      {boxes.map((box) => {
        const x = -0.99 + (box.box_number - 1) * 0.66;
        const pal = STATUS_HEX[box.status];
        const isBoxSelected = selectedBoxCode === box.location_code;

        return (
          <Slide key={box.id} out={isBoxSelected} position={[x, 0.04, 0.06]}>
            <RoundedBox
              args={[0.56, 0.42, 1.05]}
              radius={0.03}
              castShadow
              receiveShadow
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverInfo(
                  `${box.location_code} · ${pal.label} · ${box.active_batch_count} batch(es)` +
                    (box.owners.length ? ` · ${box.owners.join(", ")}` : "")
                );
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                onHoverInfo(null);
                document.body.style.cursor = "auto";
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectBox?.(box);
              }}
            >
              <meshStandardMaterial
                color={isBoxSelected ? "#14b8a6" : pal.fill}
                emissive={isBoxSelected ? "#0d9488" : pal.emissive}
                emissiveIntensity={isBoxSelected ? 0.45 : box.status === "EMPTY" ? 0 : 0.14}
                roughness={0.35}
                metalness={0.12}
              />
            </RoundedBox>
            {/* Box lid seam highlight */}
            <mesh position={[0, 0.14, 0.53]}>
              <boxGeometry args={[0.42, 0.08, 0.02]} />
              <meshStandardMaterial color={isBoxSelected ? "#fef08a" : "#ffffff"} roughness={0.4} />
            </mesh>
            {mineBoxIds.includes(box.id) && (
              <mesh position={[0, -0.08, 0.535]}>
                <boxGeometry args={[0.34, 0.07, 0.02]} />
                <meshStandardMaterial color="#f59e0b" emissive="#b45309" emissiveIntensity={0.6} />
              </mesh>
            )}
            {!compact && (isSelected || isBoxSelected) && (
              <Html position={[0, 0.34, 0.35]} center zIndexRange={[10, 0]}>
                <div
                  className={`pointer-events-none select-none rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold shadow-xs ${
                    isBoxSelected
                      ? "bg-[#142338] text-white"
                      : "bg-white/95 text-slate-800 border border-slate-300"
                  }`}
                >
                  {box.code}
                </div>
              </Html>
            )}
          </Slide>
        );
      })}
    </group>
  );
}

export default function FreezerScene3D({
  fridge,
  selectedUnitCode,
  selectedTrayNumber,
  selectedBoxCode,
  doorOpen = true,
  blueprint = false,
  compact = false,
  resetSignal = 0,
  onSelectUnit,
  onSelectTray,
  onSelectBox,
  mineBoxIds = [],
  onDoorClick,
}: Scene3DProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [hoveredUnit, setHoveredUnit] = useState<string | null>(null);
  const [hoverText, setHoverText] = useState<string | null>(null);

  const selectedUnit = useMemo(() => {
    if (!fridge || !selectedUnitCode) return null;
    return fridge.units.find((u) => u.code === selectedUnitCode) || null;
  }, [fridge, selectedUnitCode]);

  const cameraTarget = useMemo<{ pos: [number, number, number]; look: [number, number, number] }>(() => {
    if (selectedUnit && selectedTrayNumber) {
      const ty = 1.24 - (selectedTrayNumber - 1) * 0.84;
      return { pos: [2.5, ty + 0.9, 4.1], look: [0, ty, 0.25] };
    }
    if (selectedUnit) {
      return { pos: [3.8, 1.15, 6.7], look: [-0.15, 0, 0] };
    }
    return compact ? { pos: [4.9, 1.9, 7.8], look: [0, 0.02, 0] } : { pos: [5.0, 1.8, 7.6], look: [0, 0.02, 0] };
  }, [selectedUnit, selectedTrayNumber, compact]);

  const bgColor = blueprint ? "#102035" : "#eef3f8";

  const unitMap = useMemo(() => {
    const map = new Map<string, Unit3D>();
    fridge?.units.forEach((u) => map.set(u.code, u));
    return map;
  }, [fridge]);

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: cameraTarget.pos, fov: 38, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <color attach="background" args={[bgColor]} />

        {/* Clean offline scientific studio lighting — zero external HDR CDNs */}
        <hemisphereLight args={["#f8fafc", "#64748b", blueprint ? 1.35 : 1.1]} />
        <directionalLight
          position={[6, 9, 7]}
          intensity={blueprint ? 1.55 : 1.25}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-6, 3, -4]} intensity={blueprint ? 0.75 : 0.45} color="#7dd3fc" />

        {/* Subtle floor plane for grounding shadows */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.47, 0]} receiveShadow>
          <planeGeometry args={[18, 18]} />
          <meshStandardMaterial color={blueprint ? "#0c192b" : "#e2e8f0"} roughness={0.9} metalness={0.05} />
        </mesh>
        <gridHelper
          args={[12, 16, blueprint ? "#1e3a5f" : "#cbd5e1", blueprint ? "#162c47" : "#dbe4ee"]}
          position={[0, -2.46, 0]}
        />

        {selectedUnit ? (
          <UnitRackDrilldown
            unit={selectedUnit}
            selectedTrayNumber={selectedTrayNumber}
            selectedBoxCode={selectedBoxCode}
            compact={compact}
            onSelectTray={onSelectTray}
            onSelectBox={onSelectBox}
            mineBoxIds={mineBoxIds}
            onHoverInfo={setHoverText}
          />
        ) : (
          <group>
            <CabinetShell doorOpen={doorOpen} blueprint={blueprint} onDoorClick={onDoorClick} />

            {/* 5 × 5 Unit compartments */}
            {ROWS.map((row, rIdx) =>
              [1, 2, 3, 4, 5].map((col, cIdx) => {
                const code = `${row}${col}`;
                const x = -1.2 + cIdx * 0.6;
                const y = 1.62 - rIdx * 0.78;
                const unit = unitMap.get(code);

                if (blueprint || !unit) {
                  return (
                    <RoundedBox key={code} args={[0.52, 0.68, 1.2]} radius={0.03} position={[x, y, 0]}>
                      <meshStandardMaterial
                        color="#2dd4bf"
                        emissive="#0d9488"
                        emissiveIntensity={0.28}
                        transparent
                        opacity={0.45}
                        roughness={0.35}
                        metalness={0.2}
                      />
                    </RoundedBox>
                  );
                }

                return (
                  <UnitCompartment
                    key={code}
                    unit={unit}
                    position={[x, y, 0]}
                    isSelected={selectedUnitCode === code}
                    isHovered={hoveredUnit === code}
                    compact={compact}
                    mine={unit.boxes.some((b) => mineBoxIds.includes(b.id))}
                    onHover={(c) => {
                      setHoveredUnit(c);
                      if (c) {
                        setHoverText(
                          `${fridge?.code} · Unit ${unit.code} — ${unit.occupied_trays}/4 trays occ. (${unit.occupied_boxes} occ, ${unit.empty_boxes} empty)`
                        );
                      } else {
                        setHoverText(null);
                      }
                    }}
                    onClick={() => onSelectUnit?.(unit.code)}
                  />
                );
              })
            )}
          </group>
        )}

        <OrbitControls
          ref={controlsRef}
          enableDamping
          dampingFactor={0.08}
          minDistance={2.8}
          maxDistance={12}
          maxPolarAngle={Math.PI * 0.495}
        />
        <CameraRig
          controlsRef={controlsRef}
          targetPos={cameraTarget.pos}
          targetLookAt={cameraTarget.look}
          resetSignal={resetSignal}
        />
      </Canvas>

      {/* Hover status readout */}
      {hoverText && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg border border-slate-200/90 bg-white/95 backdrop-blur-xs px-3 py-1.5 text-[11px] font-medium text-slate-800 shadow-sm max-w-[85%] truncate">
          {hoverText}
        </div>
      )}
    </div>
  );
}
