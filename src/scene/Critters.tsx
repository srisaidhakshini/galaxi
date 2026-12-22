import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { air, airGlsl, airShared } from "./atmosphere";
import { bake, box, type Part } from "./bake";
import {
  WATER_LEVEL,
  findOpen,
  groundHeight,
  riverSlope,
  riverZ,
  seeded,
  type World,
} from "./layout";
import { puff } from "./Puffs";
import { HOP, pets, touch, type Pet } from "./Touch";

/** Limbs are painted into the mesh and bent on the graphics card. */
const enum Limb {
  Body,
  Head,
  LegA,
  LegB,
  Wing,
  Tail,
}
type Pivot = [number, number, number];
interface Joint {
  limb: Limb;
  pivot?: Pivot;
  parts: Part[];
}
function animal(joints: Joint[]) {
  const all = joints.flatMap((j) => j.parts),
    geometry = bake(all),
    joint: number[] = [];
  for (const { limb, pivot = [0, 0, 0], parts } of joints)
    for (const p of parts) {
      const count = (p.geo.index ?? p.geo.getAttribute("position")).count;
      for (let i = 0; i < count; i++) joint.push(limb, ...pivot);
    }
  geometry.setAttribute("joint", new THREE.Float32BufferAttribute(joint, 4));
  return geometry;
}
let fur: THREE.MeshLambertMaterial | undefined;
/** pose: head pitch, stride angle, wing lift, tail swing. */
const furMaterial = () => {
  if (fur) return fur;
  fur = new THREE.MeshLambertMaterial({ vertexColors: true });
  fur.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, airShared);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${airGlsl}\nattribute vec4 joint;\nattribute vec4 pose;
        vec3 bend(vec3 p) {
          float limb = joint.x;
          float a = 0.0;
          if (limb > 0.5 && limb < 1.5) a = pose.x;
          else if (limb > 1.5 && limb < 2.5) a = pose.y;
          else if (limb > 2.5 && limb < 3.5) a = -pose.y;
          if (limb < 3.5) return vec3(p.x, cos(a) * p.y - sin(a) * p.z, sin(a) * p.y + cos(a) * p.z);
          if (limb < 4.5) { a = pose.z * sign(p.x + joint.y); return vec3(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y, p.z); }
          a = pose.w;
          return vec3(cos(a) * p.x + sin(a) * p.z, p.y, cos(a) * p.z - sin(a) * p.x);
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal = bend(normal);",
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `vec3 transformed = bend(position - joint.yzw) + joint.yzw;
        transformed *= max(grown((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz), 0.0);`,
      );
  };
  fur.customProgramCacheKey = () => "fur";
  return fur;
};

const ball = new THREE.SphereGeometry(1, 10, 8),
  dot = new THREE.SphereGeometry(1, 6, 5);
const eyes = (x: number, y: number, z: number, r: number): Part[] =>
  [-1, 1].map((s) => ({
    geo: dot,
    at: [s * x, y, z],
    scale: r,
    color: "#27211f",
  }));

function sheep() {
  const random = seeded(12),
    wool: Part[] = [
      {
        geo: ball,
        at: [0, 0.62, 0],
        scale: [0.33, 0.29, 0.44],
        color: "#f4ecdd",
      },
    ];
  for (let i = 0; i < 26; i++) {
    const y = 1 - (i / 25) * 1.7,
      r = Math.sqrt(Math.max(0, 1 - y * y)),
      a = i * 2.399;
    wool.push({
      geo: dot,
      at: [Math.cos(a) * r * 0.31, 0.62 + y * 0.26, Math.sin(a) * r * 0.41],
      scale: 0.13 + random() * 0.05,
      color: ["#fbf5e8", "#efe5d3", "#f6eedf"][i % 3],
    });
  }
  const leg = (x: number, z: number) =>
    box([x, 0.2, z], [0.09, 0.42, 0.09], "#4b403c");
  return animal([
    { limb: Limb.Body, parts: wool },
    {
      limb: Limb.Head,
      pivot: [0, 0.72, 0.36],
      parts: [
        {
          geo: ball,
          at: [0, 0.8, 0.56],
          scale: [0.12, 0.13, 0.2],
          color: "#4f433f",
        },
        {
          geo: ball,
          at: [0, 0.91, 0.46],
          scale: [0.15, 0.1, 0.13],
          color: "#f8f1e3",
        },
        ...[-1, 1].map((s): Part => ({
          geo: ball,
          at: [s * 0.17, 0.83, 0.47],
          turn: [0, 0, s * -0.5],
          scale: [0.1, 0.035, 0.055],
          color: "#5c4e49",
        })),
        ...eyes(0.09, 0.85, 0.67, 0.022),
      ],
    },
    { limb: Limb.LegA, pivot: [0, 0.4, 0.22], parts: [leg(-0.15, 0.22)] },
    { limb: Limb.LegB, pivot: [0, 0.4, 0.22], parts: [leg(0.15, 0.22)] },
    { limb: Limb.LegB, pivot: [0, 0.4, -0.22], parts: [leg(-0.15, -0.22)] },
    { limb: Limb.LegA, pivot: [0, 0.4, -0.22], parts: [leg(0.15, -0.22)] },
    {
      limb: Limb.Tail,
      pivot: [0, 0.68, -0.4],
      parts: [
        {
          geo: dot,
          at: [0, 0.64, -0.46],
          scale: [0.07, 0.11, 0.08],
          color: "#f4ecdd",
        },
      ],
    },
  ]);
}
function hen(chick = false) {
  const leg = (x: number): Part[] => [
    box([x, 0.09, 0], [0.025, 0.18, 0.025], "#e2a23c"),
    box([x, 0.012, 0.035], [0.07, 0.015, 0.1], "#e2a23c"),
  ];
  const comb: Part[] = [
    ...[0, 1, 2].map((i): Part => ({
      geo: dot,
      at: [0, 0.57 - i * 0.008, 0.19 - i * 0.04],
      scale: [0.018, 0.034, 0.025],
      color: "#d84a3c",
    })),
    {
      geo: dot,
      at: [0, 0.415, 0.235],
      scale: [0.018, 0.035, 0.018],
      color: "#d84a3c",
    },
  ];
  return animal([
    {
      limb: Limb.Body,
      parts: [
        {
          geo: ball,
          at: [0, 0.29, 0],
          scale: [0.14, 0.14, 0.19],
          color: "#ffffff",
        },
        {
          geo: ball,
          at: [0, 0.37, -0.17],
          turn: [0.7, 0, 0],
          scale: [0.05, 0.15, 0.08],
          color: "#d9cdbb",
        },
      ],
    },
    {
      limb: Limb.Head,
      pivot: [0, 0.33, 0.1],
      parts: [
        {
          geo: ball,
          at: [0, 0.43, 0.15],
          scale: [0.075, 0.13, 0.08],
          color: "#ffffff",
        },
        {
          geo: new THREE.ConeGeometry(0.028, 0.08, 5).rotateX(Math.PI / 2),
          at: [0, 0.48, 0.26],
          color: "#eda63a",
        },
        ...(chick ? [] : comb),
        ...eyes(0.06, 0.5, 0.2, 0.013),
      ],
    },
    ...[-1, 1].map((s): Joint => ({
      limb: Limb.Wing,
      pivot: [s * 0.12, 0.35, 0],
      parts: [
        {
          geo: ball,
          at: [s * 0.14, 0.29, -0.02],
          scale: [0.035, 0.09, 0.13],
          color: "#e9dcc8",
        },
      ],
    })),
    { limb: Limb.LegA, pivot: [0, 0.2, 0], parts: leg(-0.055) },
    { limb: Limb.LegB, pivot: [0, 0.2, 0], parts: leg(0.055) },
  ]);
}
function duck() {
  return animal([
    {
      limb: Limb.Body,
      parts: [
        {
          geo: ball,
          at: [0, 0.1, 0],
          scale: [0.17, 0.13, 0.27],
          color: "#fbf6ea",
        },
        {
          geo: ball,
          at: [0, 0.18, -0.25],
          turn: [0.6, 0, 0],
          scale: [0.07, 0.04, 0.11],
          color: "#efe6d4",
        },
      ],
    },
    {
      limb: Limb.Head,
      pivot: [0, 0.18, 0.16],
      parts: [
        {
          geo: ball,
          at: [0, 0.26, 0.19],
          scale: [0.06, 0.14, 0.065],
          color: "#ffffff",
        },
        {
          geo: ball,
          at: [0, 0.39, 0.21],
          scale: [0.085, 0.085, 0.095],
          color: "#ffffff",
        },
        {
          geo: ball,
          at: [0, 0.37, 0.32],
          scale: [0.045, 0.018, 0.075],
          color: "#f0a23a",
        },
        ...eyes(0.07, 0.41, 0.25, 0.014),
      ],
    },
    ...[-1, 1].map((s): Joint => ({
      limb: Limb.Wing,
      pivot: [s * 0.13, 0.17, 0],
      parts: [
        {
          geo: ball,
          at: [s * 0.16, 0.14, -0.04],
          scale: [0.04, 0.085, 0.19],
          color: "#f0e8d8",
        },
      ],
    })),
  ]);
}
function cat() {
  const coat = "#e8994a",
    dark = "#c97630",
    cream = "#fff3e0",
    leg = (x: number, z: number): Part[] => [
      { geo: ball, at: [x, 0.12, z], scale: [0.042, 0.13, 0.05], color: coat },
      {
        geo: ball,
        at: [x, 0.025, z + 0.02],
        scale: [0.045, 0.03, 0.06],
        color: cream,
      },
    ];
  return animal([
    {
      limb: Limb.Body,
      parts: [
        {
          geo: ball,
          at: [0, 0.27, -0.08],
          scale: [0.135, 0.14, 0.18],
          color: coat,
        },
        {
          geo: ball,
          at: [0, 0.27, 0.08],
          scale: [0.12, 0.13, 0.16],
          color: coat,
        },
        {
          geo: ball,
          at: [0, 0.23, 0.15],
          scale: [0.09, 0.1, 0.105],
          color: cream,
        },
        ...[-0.17, -0.07, 0.03].map((z): Part => ({
          geo: ball,
          at: [0, 0.3, z],
          scale: [0.128, 0.122, 0.022],
          color: dark,
        })),
      ],
    },
    {
      limb: Limb.Head,
      pivot: [0, 0.34, 0.18],
      parts: [
        {
          geo: ball,
          at: [0, 0.46, 0.24],
          scale: [0.16, 0.135, 0.135],
          color: coat,
        },
        ...[-1, 1].flatMap((s): Part[] => [
          {
            geo: ball,
            at: [s * 0.032, 0.42, 0.355],
            scale: [0.045, 0.036, 0.03],
            color: cream,
          },
          {
            geo: new THREE.ConeGeometry(0.06, 0.12, 4),
            at: [s * 0.095, 0.595, 0.22],
            turn: [0, 0.78, s * -0.22],
            color: coat,
          },
          {
            geo: new THREE.ConeGeometry(0.034, 0.075, 4),
            at: [s * 0.092, 0.59, 0.246],
            turn: [0.1, 0.78, s * -0.22],
            color: "#f0b3a4",
          },
          {
            geo: ball,
            at: [s * 0.062, 0.482, 0.348],
            scale: [0.026, 0.031, 0.02],
            color: "#6fae5c",
          },
          {
            geo: dot,
            at: [s * 0.062, 0.482, 0.366],
            scale: [0.009, 0.022, 0.006],
            color: "#221c1a",
          },
        ]),
        { geo: dot, at: [0, 0.445, 0.384], scale: 0.013, color: "#d0696b" },
        {
          geo: ball,
          at: [0, 0.58, 0.25],
          scale: [0.02, 0.02, 0.07],
          color: dark,
        },
      ],
    },
    { limb: Limb.LegA, pivot: [0, 0.22, 0.14], parts: leg(-0.075, 0.14) },
    { limb: Limb.LegB, pivot: [0, 0.22, 0.14], parts: leg(0.075, 0.14) },
    { limb: Limb.LegB, pivot: [0, 0.22, -0.15], parts: leg(-0.075, -0.15) },
    { limb: Limb.LegA, pivot: [0, 0.22, -0.15], parts: leg(0.075, -0.15) },
    {
      limb: Limb.Tail,
      pivot: [0, 0.32, -0.22],
      parts: [
        {
          geo: new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, 0.3, -0.2),
              new THREE.Vector3(0, 0.36, -0.34),
              new THREE.Vector3(0, 0.5, -0.4),
              new THREE.Vector3(0, 0.64, -0.36),
            ]),
            10,
            0.036,
            7,
          ),
          color: coat,
        },
        {
          geo: ball,
          at: [0, 0.645, -0.36],
          scale: [0.042, 0.06, 0.042],
          color: cream,
        },
      ],
    },
  ]);
}

interface Creature extends Pet {
  color: string;
  heading: number;
  home: { x: number; z: number; r: number };
  goal: { x: number; z: number };
  /** Seconds left standing still. */
  rest: number;
  gait: number;
  phase: number;
  /** Seconds left of running from the pointer. */
  fright: number;
}
type Step = (
  c: Creature,
  dt: number,
  t: number,
) => [number, number, number, number];

/** A small flock: one draw call, with simple behaviour for each member. */
function Flock({
  geometry,
  creatures,
  step,
  motion,
}: {
  geometry: THREE.BufferGeometry;
  creatures: Creature[];
  step: Step;
  motion: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null),
    first = useRef(true);
  const own = useMemo(() => {
    const g = geometry.clone();
    g.setAttribute(
      "pose",
      new THREE.InstancedBufferAttribute(
        new Float32Array(creatures.length * 4),
        4,
      ),
    );
    return g;
  }, [geometry, creatures]);
  useEffect(() => {
    first.current = true;
    creatures.forEach((c, i) =>
      mesh.current?.setColorAt(i, new THREE.Color(c.color)),
    );
    if (mesh.current?.instanceColor)
      mesh.current.instanceColor.needsUpdate = true;
    return () => own.dispose();
  }, [own, creatures]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    pets.add(creatures);
    return () => void pets.delete(creatures);
  }, [creatures]);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m || (!motion && !first.current)) return;
    first.current = false;
    const pose = own.getAttribute("pose");
    creatures.forEach((c, i) => {
      const [head, stride, wing, tail] = step(
        c,
        motion ? Math.min(dt, 0.05) : 0,
        air.uTime.value,
      );
      pose.setXYZW(i, head, stride, wing, tail);
      c.hop = Math.max(0, c.hop - dt);
      const lift = Math.sin((c.hop / HOP) * Math.PI) * 0.42;
      o.position.set(c.x, c.y + lift, c.z);
      o.rotation.set(0, c.heading, 0);
      o.scale.setScalar(c.scale);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    pose.needsUpdate = true;
    m.instanceMatrix.needsUpdate = true;
  });
  if (!creatures.length) return null;
  return (
    <instancedMesh
      ref={mesh}
      args={[own, furMaterial(), creatures.length]}
      castShadow
      frustumCulled={false}
      dispose={null}
      raycast={() => null}
    />
  );
}

/** How near the pointer is, while it is moving. */
const pointerGap = (c: Creature, t: number) =>
  t - touch.moved < 1.4 ? Math.hypot(c.x - touch.x, c.z - touch.z) : Infinity;
const turnTo = (c: Creature, heading: number, rate: number, dt: number) => {
  const d = Math.atan2(
    Math.sin(heading - c.heading),
    Math.cos(heading - c.heading),
  );
  c.heading += d * (1 - Math.exp(-rate * dt));
  return Math.abs(d);
};
/** Walk to a goal, rest there, then choose another one nearby. */
function wander(
  c: Creature,
  dt: number,
  speed: number,
  rest: [number, number],
) {
  if (c.rest > 0) {
    c.rest -= dt;
    return false;
  }
  const dx = c.goal.x - c.x,
    dz = c.goal.z - c.z,
    d = Math.hypot(dx, dz);
  if (d < 0.06) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * c.home.r;
    c.goal = { x: c.home.x + Math.cos(a) * r, z: c.home.z + Math.sin(a) * r };
    c.rest = rest[0] + Math.random() * (rest[1] - rest[0]);
    return false;
  }
  if (turnTo(c, Math.atan2(dx, dz), 5, dt) < 0.7) {
    const s = Math.min(d, speed * dt);
    c.x += (dx / d) * s;
    c.z += (dz / d) * s;
    c.gait += s;
  }
  return true;
}
const dip = (t: number) => THREE.MathUtils.smoothstep(Math.sin(t), -0.35, 0.25);

export function Critters({ world, motion }: { world: World; motion: boolean }) {
  const shapes = useMemo(
    () => ({
      sheep: sheep(),
      hen: hen(),
      chick: hen(true),
      duck: duck(),
      cat: cat(),
    }),
    [],
  );
  useEffect(
    () => () => Object.values(shapes).forEach((g) => g.dispose()),
    [shapes],
  );
  const flocks = useMemo(() => {
    const random = seeded(71);
    const group = (
      count: number,
      at: { x: number; z: number } | undefined,
      r: number,
      look: (i: number) => { scale: number; color: string },
      height = 0,
    ): Creature[] =>
      at
        ? Array.from({ length: count }, (_, i) => {
            const a = i * 2.4 + random(),
              d = Math.sqrt((i + 0.4) / count) * r,
              x = at.x + Math.cos(a) * d,
              z = at.z + Math.sin(a) * d;
            return {
              ...look(i),
              x,
              y: height,
              z,
              heading: random() * 6.28,
              home: { ...at, r },
              goal: { x, z },
              rest: random() * 5,
              gait: 0,
              phase: random() * 20,
              fright: 0,
              hop: 0,
            };
          })
        : [];
    const wool = (i: number) => ({
      scale: i % 4 === 3 ? 0.72 : 1.18 + random() * 0.2,
      color: i % 5 === 2 ? "#8d7a6d" : "#ffffff",
    });
    const feathers = (i: number) => ({
      scale: 1.35,
      color: ["#ffffff", "#c9824e", "#f3dfc0"][i],
    });
    const down = () => ({ scale: 0.66 + random() * 0.1, color: "#ffd66b" });
    const sheep: Creature[] = [],
      hens: Creature[] = [],
      chicks: Creature[] = [],
      ducks: Creature[] = [],
      cats: Creature[] = [];
    for (const d of world.districts) {
      sheep.push(
        ...group(5, findOpen(world, d.x - 1.2, 11.9, 2.2), 2.2, wool),
        ...group(4, findOpen(world, d.x + 15, -11, 2.6), 2.6, wool),
      );
      const run = findOpen(world, d.x + 2.5, 8.7, 1.5);
      hens.push(...group(3, run, 1.5, feathers));
      chicks.push(...group(4, run, 1.2, down));
      ducks.push(
        ...group(
          4,
          { x: d.x + d.bridge + 9, z: 0 },
          1,
          (i) => ({
            scale: i ? 0.72 : 1.35,
            color: i ? "#ffe07a" : "#ffffff",
          }),
          WATER_LEVEL,
        ),
      );
      // The cat owns the stone rim around the fountain.
      cats.push(
        ...group(
          1,
          { x: d.x, z: 0 },
          1,
          () => ({ scale: 1.5, color: "#ffffff" }),
          0.61,
        ),
      );
    }
    return { sheep, hens, chicks, ducks, cats };
  }, [world]);

  const steps = useMemo(() => {
    const graze: Step = (c, dt, t) => {
      const watched = pointerGap(c, t) < 2.4,
        walking = !watched && wander(c, dt, 0.42, [5, 14]);
      c.y = groundHeight(world, c.x, c.z);
      if (watched) {
        // Heads come up, and they look at you while they chew.
        turnTo(c, Math.atan2(touch.x - c.x, touch.z - c.z), 2.2, dt);
        return [
          -0.12 + Math.sin(t * 8 + c.phase) * 0.03,
          0,
          0,
          Math.sin(t * 11 + c.phase) * 0.5,
        ];
      }
      const chew = Math.sin(t * 7 + c.phase) * 0.05;
      return [
        walking ? 0.12 : dip(t * 0.42 + c.phase) * 1.02 + chew,
        walking ? Math.sin(c.gait * 9) * 0.5 : 0,
        0,
        Math.sin(t * 9 + c.phase) * 0.5 * dip(t * 0.6 + c.phase * 2),
      ];
    };
    const peck: Step = (c, dt, t) => {
      if (dt && c.fright <= 0 && pointerGap(c, t) < 1.25) {
        // Scatter, but stay close to the flock.
        const a =
            Math.atan2(c.x - touch.x, c.z - touch.z) + (Math.random() - 0.5),
          x = c.x + Math.sin(a) * 1.7 - c.home.x,
          z = c.z + Math.cos(a) * 1.7 - c.home.z,
          keep = Math.min(1, (c.home.r + 0.9) / Math.hypot(x, z));
        c.goal = { x: c.home.x + x * keep, z: c.home.z + z * keep };
        c.rest = 0;
        c.fright = 0.8;
      }
      c.fright = Math.max(0, c.fright - dt);
      const running = c.fright > 0,
        walking = wander(c, dt, running ? 2.7 : 0.85, [1.2, 4]);
      const beat =
        Math.max(0, Math.sin(t * 9 + c.phase)) * dip(t * 1.4 + c.phase);
      return [
        // A hen's head snaps forward with every step.
        walking ? Math.sin(c.gait * 22) * 0.2 : beat * 1.25,
        walking ? Math.sin(c.gait * 22) * 0.7 : 0,
        (running ? 1 : Math.max(0, Math.sin(t * 0.7 + c.phase) - 0.94) * 14) *
          Math.abs(Math.sin(t * 26)),
        0,
      ];
    };
    const paddle: Step = (c, dt, t) => {
      const i = flocks.ducks.indexOf(c) % 4,
        // Ducklings follow in a line and keep to the same course.
        at = t * 0.1 - i * (0.088 + 0.01 * Math.sin(t + i)),
        course = (k: number) => {
          const x = c.home.x + Math.sin(k) * 5.6;
          return { x, z: riverZ(world.river, x) + Math.cos(k) * 0.95 };
        },
        p = course(at),
        q = course(at + 0.02);
      c.x = p.x;
      c.z = p.z;
      c.y = WATER_LEVEL + Math.sin(t * 2.4 + i * 1.7) * 0.014;
      c.heading = Math.atan2(q.x - p.x, q.z - p.z);
      return [
        Math.sin(t * 1.2 + i) * 0.08 +
          Math.max(0, Math.sin(t * 0.33 + i * 2) - 0.8) * 5,
        0,
        Math.max(0, Math.sin(t * 0.5 + i * 1.3) - 0.95) *
          18 *
          Math.abs(Math.sin(t * 24)),
        0,
      ];
    };
    const prowl: Step = (c, dt, t) => {
      // Stroll along the rim, pause to look around, then stroll on.
      const cycle = (t * 0.05 + c.phase) % 1,
        walking = cycle < 0.55;
      if (dt && walking) c.gait += dt * 0.42;
      const a = c.gait / 2.03;
      c.x = c.home.x + Math.cos(a) * 2.03;
      c.z = Math.sin(a) * 2.03;
      turnTo(c, walking ? -a : -a + 0.9, 3, dt || 1);
      return [
        walking ? Math.sin(c.gait * 14) * 0.05 : Math.sin(t * 0.9) * 0.16 + 0.1,
        walking ? Math.sin(c.gait * 14) * 0.55 : 0,
        0,
        Math.sin(t * (walking ? 2.4 : 1.3) + c.phase) * 0.7,
      ];
    };
    return { graze, peck, paddle, prowl };
  }, [world, flocks]);

  return (
    <>
      <Flock
        geometry={shapes.sheep}
        creatures={flocks.sheep}
        step={steps.graze}
        motion={motion}
      />
      <Flock
        geometry={shapes.hen}
        creatures={flocks.hens}
        step={steps.peck}
        motion={motion}
      />
      <Flock
        geometry={shapes.chick}
        creatures={flocks.chicks}
        step={steps.peck}
        motion={motion}
      />
      <Flock
        geometry={shapes.duck}
        creatures={flocks.ducks}
        step={steps.paddle}
        motion={motion}
      />
      <Flock
        geometry={shapes.cat}
        creatures={flocks.cats}
        step={steps.prowl}
        motion={motion}
      />
      <Fish world={world} motion={motion} />
    </>
  );
}

/** Every so often a fish leaps clear of the river. */
function Fish({ world, motion }: { world: World; motion: boolean }) {
  const mesh = useRef<THREE.Mesh>(null),
    leap = useRef({ next: 4, start: -9, x: 0, z: 0, side: 1, landed: true });
  const shape = useMemo(
    () =>
      bake([
        { geo: ball, scale: [0.06, 0.09, 0.2], color: "#ee9a5a" },
        {
          geo: ball,
          at: [0, -0.03, 0.02],
          scale: [0.05, 0.06, 0.17],
          color: "#ffe9cf",
        },
        {
          geo: new THREE.ConeGeometry(0.1, 0.14, 4).rotateX(Math.PI / 2),
          at: [0, 0, -0.24],
          scale: [0.3, 1, 1],
          color: "#e07f3f",
        },
      ]),
    [],
  );
  useEffect(() => () => shape.dispose(), [shape]);
  const material = useMemo(
    () => new THREE.MeshLambertMaterial({ vertexColors: true }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const m = mesh.current,
      l = leap.current,
      t = air.uTime.value;
    if (!m) return;
    m.visible = false;
    if (!motion) return;
    if (t > l.next) {
      const d =
        world.districts[Math.floor(Math.random() * world.districts.length)];
      l.x =
        d.x +
        d.bridge +
        (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4);
      l.z = riverZ(world.river, l.x);
      l.side = Math.random() < 0.5 ? -1 : 1;
      l.start = t;
      l.next = t + 6 + Math.random() * 8;
      l.landed = false;
      puff("splash", { x: l.x, y: WATER_LEVEL, z: l.z }, 9);
    }
    const p = (t - l.start) / 0.95;
    if (p > 1) {
      if (!l.landed) {
        l.landed = true;
        puff(
          "splash",
          { x: l.x + l.side * 1.3, y: WATER_LEVEL, z: l.z },
          12,
          1.2,
        );
      }
      return;
    }
    m.visible = true;
    m.position.set(
      l.x + l.side * p * 1.3,
      WATER_LEVEL + Math.sin(p * Math.PI) * 0.85,
      l.z,
    );
    m.rotation.set(
      -Math.cos(p * Math.PI) * 1.05,
      (l.side * Math.PI) / 2 - riverSlope(world.river, l.x) * 0.5,
      Math.sin(p * 20) * 0.2,
      "YXZ",
    );
  });
  return (
    <mesh
      ref={mesh}
      geometry={shape}
      material={material}
      scale={1.4}
      visible={false}
      dispose={null}
    />
  );
}
