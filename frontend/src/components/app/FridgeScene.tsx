import { useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { Box3D, Fridge3D, Unit3D } from "../../types";
import { STATUS_HEX } from "../3d/utils";

export interface FridgeSceneProps {
  fridge: Fridge3D;
  doorOpen: boolean;
  unit: Unit3D | null;
  tray: number | null;
  boxId: number | null;
  mine: number[];
  /** A sample is being taken out of the open box. */
  taking: boolean;
  onDoor: () => void;
  onUnit: (code: string) => void;
  onTray: (tray: number) => void;
  onBox: (box: Box3D) => void;
}

const ROWS = ["A", "B", "C", "D", "E"];
const FOV = 36;
const AMBER = "#f59e0b";
const STEEL = "#0b2a5b";

const drawerPosition = (code: string): [number, number, number] => [
  -1.2 + (Number(code.slice(1)) - 1) * 0.6,
  1.6 - ROWS.indexOf(code[0]) * 0.78,
  0,
];
const shelfY = (tray: number) => 1.2 - (tray - 1) * 0.8;
const boxX = (box: number) => -0.93 + (box - 1) * 0.62;

/** Ease towards a value at the same speed on any frame rate. */
const ease = (from: number, to: number, delta: number, speed = 7) =>
  THREE.MathUtils.lerp(from, to, 1 - Math.exp(-speed * delta));

function Glide({ to, scale = 1, from, fromScale, children }: {
  to: [number, number, number];
  scale?: number;
  from?: [number, number, number];
  fromScale?: number;
  children: ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const start = useRef({ position: from ?? to, scale: fromScale ?? scale });
  useFrame((_, delta) => {
    const g = ref.current;
    if (!g) return;
    g.position.set(ease(g.position.x, to[0], delta), ease(g.position.y, to[1], delta), ease(g.position.z, to[2], delta));
    g.scale.setScalar(ease(g.scale.x, scale, delta));
  });
  return (
    <group ref={ref} position={start.current.position} scale={start.current.scale} /* NOSONAR three.js prop */>
      {children}
    </group>
  );
}

/**
 * Keeps the subject in frame at every step: the distance is worked out from the
 * screen's shape, so the model cannot drift or be cut off.
 */
function CameraFit({ center, width, height, depth, tilt }: {
  center: [number, number, number];
  width: number;
  height: number;
  depth: number;
  tilt: number;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const look = useRef(new THREE.Vector3(...center));
  const first = useRef(true);

  useFrame((_, delta) => {
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const aspect = size.width / Math.max(size.height, 1);
    const distance = Math.max(height / 2 / half, width / 2 / (half * aspect)) + depth / 2;
    const to = new THREE.Vector3(center[0], center[1] + Math.sin(tilt) * distance, center[2] + Math.cos(tilt) * distance);
    const k = first.current ? 1 : 1 - Math.exp(-5 * delta);
    first.current = false;
    camera.position.lerp(to, k);
    look.current.lerp(new THREE.Vector3(...center), k);
    camera.lookAt(look.current);
  });
  return null;
}

/** A tap, not the end of a drag. */
const tap = (fn: () => void) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation();
  if (e.delta < 8) fn();
};

function Slab({ size, position, color, metal = 0.3 }: {
  size: [number, number, number];
  position: [number, number, number];
  color: string;
  metal?: number;
}) {
  return (
    <mesh position={position} /* NOSONAR three.js prop */>
      <boxGeometry args={size} /* NOSONAR three.js prop */ />
      <meshStandardMaterial color={color} roughness={0.45} metalness={metal} /* NOSONAR three.js prop */ />
    </mesh>
  );
}

function Door({ open, onTap }: { open: boolean; onTap: () => void }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y = ease(ref.current.rotation.y, open ? -2.05 : 0, delta, 5);
  });
  return (
    <group ref={ref} position={[-1.68, 0, 0.9]} /* NOSONAR three.js prop */>
      <Slab size={[3.36, 0.14, 0.08]} position={[1.68, 2.12, 0]} color={STEEL} />
      <Slab size={[3.36, 0.14, 0.08]} position={[1.68, -2.12, 0]} color={STEEL} />
      <Slab size={[0.14, 4.38, 0.08]} position={[0.07, 0, 0]} color={STEEL} />
      <Slab size={[0.14, 4.38, 0.08]} position={[3.29, 0, 0]} color={STEEL} />
      <mesh position={[1.68, 0, 0]} onClick={open ? undefined : tap(onTap)} /* NOSONAR three.js prop */>
        <boxGeometry args={[3.1, 4.12, 0.03]} /* NOSONAR three.js prop */ />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.16} depthWrite={false} /* NOSONAR three.js prop */ />
      </mesh>
      <Slab size={[0.07, 1.3, 0.09]} position={[3.12, 0.15, 0.13]} color="#8fd3ff" metal={0.8} />
    </group>
  );
}

function Cabinet({ fridge, unit, mine, doorOpen, onDoor, onUnit }: FridgeSceneProps) {
  return (
    <group>
      <Slab size={[3.4, 4.4, 0.14]} position={[0, 0, -0.85]} color="#d6efff" />
      <Slab size={[0.16, 4.4, 1.8]} position={[-1.62, 0, 0]} color="#ffffff" />
      <Slab size={[0.16, 4.4, 1.8]} position={[1.62, 0, 0]} color="#ffffff" />
      <Slab size={[3.44, 0.26, 1.9]} position={[0, 2.3, 0]} color={STEEL} />
      <Slab size={[3.44, 0.34, 1.9]} position={[0, -2.34, 0]} color={STEEL} />
      <Slab size={[1.1, 0.05, 0.02]} position={[0, 2.3, 0.97]} color="#55b8fb" />

      {fridge.units.map((u) => {
        const used = u.occupied_boxes > 0 ? STATUS_HEX.OCCUPIED.fill : u.reserved_boxes > 0 ? STATUS_HEX.RESERVED.fill : "#c9e4f8";
        const isOut = unit?.code === u.code;
        const [x, y] = drawerPosition(u.code);
        return (
          <group key={u.id} position={[x, y, 0]} visible={!isOut} /* NOSONAR three.js prop */>
            <RoundedBox args={[0.52, 0.68, 1.2]} radius={0.03} onClick={doorOpen ? tap(() => onUnit(u.code)) : undefined}>
              <meshStandardMaterial color={used} roughness={0.4} metalness={0.1} /* NOSONAR three.js prop */ />
            </RoundedBox>
            <Slab size={[0.26, 0.045, 0.04]} position={[0, -0.22, 0.61]} color="#13549f" metal={0.6} />
            {u.boxes.some((b) => mine.includes(b.id)) && <Slab size={[0.18, 0.08, 0.02]} position={[0, 0.23, 0.61]} color={AMBER} />}
          </group>
        );
      })}
      <Door open={doorOpen} onTap={onDoor} />
    </group>
  );
}

function Label({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  return (
    <Html position={position} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
      <span className="whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800 shadow-sm">
        {children}
      </span>
    </Html>
  );
}

/** An opened box: lid swings back and one tube stands for each batch inside. */
function SampleBox({ box, open, mine, label, taking, onTap }: {
  box: Box3D;
  open: boolean;
  mine: boolean;
  label: boolean;
  taking: boolean;
  onTap: () => void;
}) {
  const lid = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (lid.current) lid.current.rotation.x = ease(lid.current.rotation.x, open ? -2.1 : 0, delta, 6);
  });
  const color = box.status === "EMPTY" ? "#c9e4f8" : STATUS_HEX[box.status].fill;
  const tubes = Math.min(box.active_batch_count, 8);

  return (
    <group onClick={tap(onTap)}>
      {/* Open-topped tray of the box */}
      <Slab size={[0.54, 0.05, 0.8]} position={[0, -0.17, 0]} color={color} />
      <Slab size={[0.54, 0.34, 0.04]} position={[0, 0, 0.38]} color={color} />
      <Slab size={[0.54, 0.34, 0.04]} position={[0, 0, -0.38]} color={color} />
      <Slab size={[0.04, 0.34, 0.8]} position={[-0.25, 0, 0]} color={color} />
      <Slab size={[0.04, 0.34, 0.8]} position={[0.25, 0, 0]} color={color} />
      {mine && <Slab size={[0.3, 0.07, 0.02]} position={[0, -0.06, 0.41]} color={AMBER} />}

      {open &&
        Array.from({ length: tubes }, (_, i) => {
          const x = i % 2 === 0 ? -0.11 : 0.11;
          const z = 0.24 - Math.floor(i / 2) * 0.16;
          const leaving = taking && i === tubes - 1;
          return (
            <Glide key={i} to={[x, leaving ? 0.75 : 0.06, z]} from={[x, -0.1, z]}>
              <mesh>
                <cylinderGeometry args={[0.06, 0.06, 0.34, 16]} /* NOSONAR three.js prop */ />
                <meshStandardMaterial color="#f8fafc" roughness={0.2} metalness={0.1} /* NOSONAR three.js prop */ />
              </mesh>
              <mesh position={[0, 0.2, 0]} /* NOSONAR three.js prop */>
                <cylinderGeometry args={[0.068, 0.068, 0.07, 16]} /* NOSONAR three.js prop */ />
                <meshStandardMaterial color="#1a6fd0" />
              </mesh>
            </Glide>
          );
        })}

      {/* Lid, hinged at the back */}
      <group ref={lid} position={[0, 0.18, -0.4]} /* NOSONAR three.js prop */>
        <RoundedBox args={[0.56, 0.06, 0.82]} radius={0.02} position={[0, 0, 0.4]}>
          <meshStandardMaterial color={color} roughness={0.35} /* NOSONAR three.js prop */ />
        </RoundedBox>
      </group>
      {label && <Label position={[0, -0.14, 0.55]}>{box.code}</Label>}
    </group>
  );
}

/** One unit pulled out of the fridge: four trays of four boxes. */
function Rack({ unit, tray, boxId, mine, taking, onTray, onBox }: FridgeSceneProps & { unit: Unit3D }) {
  return (
    <group>
      <Slab size={[2.7, 3.35, 0.08]} position={[0, 0, -0.52]} color="#13549f" />
      <Slab size={[0.07, 3.35, 1.0]} position={[-1.33, 0, -0.04]} color={STEEL} metal={0.5} />
      <Slab size={[0.07, 3.35, 1.0]} position={[1.33, 0, -0.04]} color={STEEL} metal={0.5} />
      {[1, 2, 3, 4].map((t) => {
        const out = tray === t;
        return (
          <Glide key={t} to={[0, shelfY(t), out ? 1.15 : 0]}>
            <mesh position={[0, -0.23, 0]} onClick={tap(() => onTray(t))} /* NOSONAR three.js prop */>
              <boxGeometry args={[2.56, 0.07, 0.94]} /* NOSONAR three.js prop */ />
              <meshStandardMaterial color={out ? "#1a6fd0" : "#8fd3ff"} roughness={0.35} metalness={0.6} /* NOSONAR three.js prop */ />
            </mesh>
            {!tray && <Label position={[-1.5, 0, 0.5]}>T{t}</Label>}
            {unit.boxes
              .filter((b) => b.tray_number === t)
              .map((b) => {
                const open = boxId === b.id;
                return (
                  <Glide key={b.id} to={[boxX(b.box_number), open ? 0.2 : 0, open ? 0.15 : 0]}>
                    <SampleBox
                      box={b}
                      open={open}
                      mine={mine.includes(b.id)}
                      label={out}
                      taking={open && taking}
                      onTap={() => (out ? onBox(b) : onTray(t))}
                    />
                  </Glide>
                );
              })}
          </Glide>
        );
      })}
    </group>
  );
}

export default function FridgeScene(props: FridgeSceneProps) {
  const { unit, tray, boxId, doorOpen } = props;
  const [yaw, setYaw] = useState(0);
  const drag = useRef<number | null>(null);

  // What the camera should hold in view at this step.
  const view = useMemo(() => {
    if (!unit) {
      return doorOpen
        ? { center: [0, 0, 0] as [number, number, number], width: 3.7, height: 5.2, depth: 1.8, tilt: 0.08 }
        : { center: [0, 0, 0] as [number, number, number], width: 4.1, height: 5.4, depth: 1.8, tilt: 0.12 };
    }
    const front = 2.2;
    if (!tray) return { center: [-0.08, 0, front] as [number, number, number], width: 3.2, height: 3.9, depth: 1, tilt: 0.16 };
    if (!boxId) return { center: [0, shelfY(tray), front + 1.15] as [number, number, number], width: 2.75, height: 1.6, depth: 0.9, tilt: 0.55 };
    const box = unit.boxes.find((b) => b.id === boxId);
    return {
      center: [boxX(box?.box_number ?? 1), shelfY(tray) + 0.3, front + 1.3] as [number, number, number],
      width: 1.35,
      height: 1.5,
      depth: 0.8,
      tilt: 0.62,
    };
  }, [unit, tray, boxId, doorOpen]);

  const turn = !unit;

  return (
    <div
      className="h-full w-full touch-none"
      onPointerDown={(e) => (drag.current = e.clientX)}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
      onPointerMove={(e) => {
        if (drag.current === null || !turn) return;
        const dx = e.clientX - drag.current;
        drag.current = e.clientX;
        // Enough to feel solid, never enough to lose sight of the front.
        setYaw((y) => THREE.MathUtils.clamp(y + dx * 0.006, -0.6, 0.6));
      }}
    >
      <Canvas dpr={[1, 2]} camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 0.5, 12] }}>
        <color attach="background" args={["#eaf6ff"]} /* NOSONAR three.js prop */ />
        <hemisphereLight args={["#f8fafc", "#64748b", 1.15]} /* NOSONAR three.js prop */ />
        <directionalLight position={[4, 7, 8]} intensity={1.3} /* NOSONAR three.js prop */ />
        <CameraFit {...view} />
        <Glide to={[0, 0, unit ? -1.4 : 0]}>
          <group rotation={[0, turn ? yaw - 0.18 : 0, 0]} /* NOSONAR three.js prop */>
            <Cabinet {...props} />
          </group>
        </Glide>
        {unit && (
          // Grows out of the drawer that was tapped, so you can see where it came from.
          <Glide key={unit.code} to={[0, 0, 2.2]} from={drawerPosition(unit.code)} fromScale={0.2}>
            <Rack {...props} unit={unit} />
          </Glide>
        )}
      </Canvas>
    </div>
  );
}
