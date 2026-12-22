import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import type { Worker } from "../shared/domain";
import { Boundary, Opening, Person, spring } from "./City";
import { VillageLandscape } from "./Scenery";
import { ChatHouse } from "./VillageCraft";
import type { Mood } from "./scene/atmosphere";
import { Critters } from "./scene/Critters";
import { Land } from "./scene/Land";
import { Landmarks } from "./scene/Landmarks";
import { buildWorld } from "./scene/layout";
import { Wildlife } from "./scene/Life";
import { Lighting } from "./scene/Lighting";
import { Puffs } from "./scene/Puffs";
import { River } from "./scene/River";
import { Sky } from "./scene/Sky";
import { Touch } from "./scene/Touch";
import { Warmup } from "./scene/Warmup";

const houses = [
  { plot: 0, scale: 1.12, color: "#f6e6c8", accent: "#3f7f7c" },
  { plot: 1, scale: 1.05, color: "#f3ead6", accent: "#b5553f" },
  { plot: 2, scale: 1.08, color: "#f2d3b8", accent: "#4d6fa3" },
  { plot: 3, scale: 1, color: "#e6ead2", accent: "#7d679c" },
];
const villager = (id: string, status: Worker["status"], role = ""): Worker => ({
  id,
  role,
  status,
  description: "",
  dependencies: [],
  expectedOutput: "",
  workspace: "",
  latest: "",
});
const crew: Record<number, Worker> = {
  0: villager("a", "editing", "Lead"),
  1: villager("b", "completed"),
  2: villager("c", "editing"),
  3: villager("d", "running commands"),
};

function House({
  x,
  z,
  plot,
  scale,
  color,
  accent,
  motion,
}: (typeof houses)[number] & { x: number; z: number; motion: boolean }) {
  const group = useRef<THREE.Group>(null),
    age = useRef(motion ? -0.5 - plot * 0.16 : 1);
  useFrame((_, dt) => {
    age.current = motion ? Math.min(1, age.current + Math.min(dt, 0.05)) : 1;
    group.current?.scale.setScalar(
      Math.max(0.001, spring(age.current)) * scale,
    );
  });
  return (
    <group position={[x, 0, z]} rotation={[0, Math.atan2(-x, -z), 0]}>
      <group ref={group}>
        <ChatHouse
          position={[0, 0, 0]}
          color={color}
          accent={accent}
          variant={plot}
          smoke
          motion={motion}
        />
      </group>
      <Person
        worker={crew[plot]}
        index={plot}
        siteScale={scale}
        onClick={() => {}}
        motion={motion}
        badged={false}
      />
    </group>
  );
}

/** A slow drift around the square that leans toward the pointer. */
function Drift({ motion }: { motion: boolean }) {
  const lean = useRef({ x: 0, y: 0 }),
    time = useRef(0);
  useFrame(({ camera, size, pointer }, dt) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const delta = Math.min(dt, 0.05),
      wide = size.width > 860;
    if (motion) {
      time.current += delta;
      const ease = 1 - Math.exp(-2 * delta);
      lean.current.x += (pointer.x - lean.current.x) * ease;
      lean.current.y += (pointer.y - lean.current.y) * ease;
    }
    const t = time.current,
      arrive = motion ? Math.exp(-t * 0.95) : 0,
      angle =
        0.1 + Math.sin(t * 0.07) * 0.1 + lean.current.x * 0.06 - arrive * 0.6,
      span = (wide ? 30 : 36) + arrive * 26;
    camera.position.set(
      Math.sin(angle) * span,
      8.4 + arrive * 17 + Math.sin(t * 0.11) * 0.5 - lean.current.y * 0.5,
      Math.cos(angle) * span,
    );
    camera.lookAt(0, wide ? 6.4 : 9.4, -2);
    // Leave room for the form beside the village.
    if (wide)
      camera.setViewOffset(
        size.width,
        size.height,
        size.width * 0.18,
        size.height * -0.055,
        size.width,
        size.height,
      );
    else camera.clearViewOffset();
  });
  return null;
}

/** The village itself, shown behind the connection form. No real data. */
export function VillageStage({
  mood,
  motion,
}: {
  mood: Mood;
  motion: boolean;
}) {
  const world = useMemo(
    () => buildWorld([{ plot: 0, houses }], houses.length - 1),
    [],
  );
  const [quality, setQuality] = useState(0);
  const [warm, setWarm] = useState(false);
  const [district] = world.districts;
  return (
    <div className="village-stage" data-ready={warm} aria-hidden="true">
      <Boundary quiet onFail={() => {}}>
        <Canvas
          frameloop={warm ? "always" : "never"}
          shadows
          dpr={[1, [1.5, 1.25, 1][quality]]}
          camera={{ position: [3, 25, 52], fov: 42, near: 0.5, far: 3200 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
          onCreated={({ gl }) => {
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
          }}
        >
          <Warmup onReady={() => setWarm(true)} />
          <PerformanceMonitor
            bounds={(hz) => (hz > 100 ? [60, 100] : [50, 60])}
            onDecline={() => setQuality((q) => Math.min(2, q + 1))}
          />
          <Opening motion={motion} world={world} ready />
          <Drift motion={motion} />
          <Sky />
          <Lighting mood={mood} motion={motion} world={world} />
          <Land world={world} density={[1, 0.65, 0.4][quality]} />
          <River world={world} />
          <Landmarks world={world} motion={motion} balloonShift={80} />
          <Wildlife world={world} />
          <Critters world={world} motion={motion} />
          <Puffs />
          <Touch world={world} motion={motion} />
          <VillageLandscape lamps={district.lamps} />
          {houses.map((h, i) => (
            <House
              key={h.plot}
              {...h}
              x={district.sites[i].x}
              z={district.sites[i].z}
              motion={motion}
            />
          ))}
        </Canvas>
      </Boundary>
    </div>
  );
}
