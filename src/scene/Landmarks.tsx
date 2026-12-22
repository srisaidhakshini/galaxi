import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { air } from "./atmosphere";
import { bake, box, type Part } from "./bake";
import { Scattered, type Placement } from "./Land";
import { FIELD, groundHeight, seeded, type World } from "./layout";
import { mats } from "./materials";

const flat = new THREE.PlaneGeometry();

function millGeometry() {
  const ring = (points: [number, number][], sides = 10) =>
    new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      sides,
    ).toNonIndexed();
  const base = ring([
      [2.75, -0.6],
      [2.65, 1.7],
      [2.5, 1.8],
    ]),
    tower = ring([
      [2.42, 1.7],
      [1.62, 7.5],
    ]),
    cap = ring([
      [1.95, 7.45],
      [1.86, 7.85],
      [1.5, 8.6],
      [0.85, 9.2],
      [0, 9.45],
    ]);
  for (const g of [base, tower, cap]) g.computeVertexNormals();
  const stone = bake([{ geo: base, color: "#b7a98f" }], {
    density: 0.42,
    shade: (p) => 0.75 + 0.3 * THREE.MathUtils.smoothstep(p.y, -0.2, 1.3),
  });
  const plaster = bake([{ geo: tower, color: "#f5ead6" }], {
    density: 0.3,
    shade: (p) =>
      0.86 +
      0.14 * THREE.MathUtils.smoothstep(p.y, 1.7, 3) -
      0.2 * THREE.MathUtils.smoothstep(p.y, 6.6, 7.5),
  });
  const wood: Part[] = [{ geo: cap, color: "#8c5a3f" }];
  // A gallery runs round the tower at the top of the stone base.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2,
      x = Math.sin(a),
      z = Math.cos(a);
    wood.push(
      box([x * 2.85, 1.86, z * 2.85], [0.68, 0.09, 0.9], "#a57850", [0, a, 0]),
      box([x * 3.2, 2.25, z * 3.2], [0.07, 0.74, 0.07], "#8a6143", [0, a, 0]),
      box([x * 3.2, 2.62, z * 3.2], [0.82, 0.07, 0.09], "#9a6f4b", [0, a, 0]),
    );
    if (i % 2 === 0)
      wood.push(
        box([x * 2.86, 1.6, z * 2.86], [0.09, 0.62, 0.09], "#8a6143", [
          0.7,
          a,
          0,
        ]),
      );
  }
  wood.push(
    box([0, 0.75, 2.62], [1.15, 1.75, 0.16], "#8a6143"),
    box([0, 7.9, 2.1], [0.34, 0.34, 1.2], "#6f4e37"),
  );
  const paint: Part[] = [box([0, 0.72, 2.7], [0.9, 1.6, 0.08], "#b5553f")];
  const glass: Part[] = [];
  for (const [a, y] of [
    [0, 3.7],
    [0, 5.5],
    [1.25, 4.6],
    [-1.25, 4.6],
  ]) {
    const r = 2.42 - ((y - 1.7) / 5.8) * 0.8 - 0.04,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    paint.push(
      box([x, y, z], [0.68, 0.86, 0.1], "#6f4e37", [-0.14, a, 0]),
      box([x * 1.035, y, z * 1.035], [0.05, 0.66, 0.05], "#fdf4de", [
        -0.14,
        a,
        0,
      ]),
      box([x * 1.035, y, z * 1.035], [0.5, 0.05, 0.05], "#fdf4de", [
        -0.14,
        a,
        0,
      ]),
    );
    glass.push({
      geo: new THREE.PlaneGeometry(0.52, 0.7),
      at: [x * 1.032, y, z * 1.032],
      turn: [-0.14, a, 0],
      color: "#ffffff",
    });
  }
  const sails: Part[] = [],
    canvas: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      put = (part: Part, list: Part[]) => {
        const g = part.geo.clone();
        if (part.turn) g.rotateY(part.turn[1]);
        g.translate(...part.at!).rotateZ(a);
        list.push({ geo: g, color: part.color });
      };
    put(box([0, 2.45, 0], [0.14, 4.9, 0.12], "#6f4e37"), sails);
    for (let k = 0; k < 9; k++)
      put(
        box([0.44, 1.05 + k * 0.46, 0.03], [0.98, 0.045, 0.04], "#8a6143"),
        sails,
      );
    for (const x of [0.46, 0.92])
      put(box([x, 2.9, 0.03], [0.045, 3.75, 0.04], "#8a6143"), sails);
    const sheet = new THREE.PlaneGeometry(0.86, 3.66, 3, 8);
    const p = sheet.getAttribute("position");
    for (let v = 0; v < p.count; v++)
      // Filled by the wind, deepest in the middle.
      p.setZ(v, 0.17 * Math.cos(p.getX(v) * 3.4) * Math.cos(p.getY(v) * 0.82));
    sheet.computeVertexNormals();
    put(
      {
        geo: sheet,
        at: [0.46, 2.9, 0.07],
        color: i % 2 ? "#fbf1dc" : "#f0d9b5",
      },
      canvas,
    );
  }
  sails.push({
    geo: new THREE.CylinderGeometry(0.24, 0.3, 0.3, 10).rotateX(Math.PI / 2),
    color: "#59402f",
  });
  return {
    stone,
    plaster,
    wood: bake(wood, { density: 0.7 }),
    paint: bake(paint),
    glass: bake(glass, { keepUv: true }),
    sails: bake(sails, { density: 0.8 }),
    canvas: bake(canvas),
  };
}

function Windmill({ world, motion }: { world: World; motion: boolean }) {
  const sails = useRef<THREE.Group>(null);
  const shapes = useMemo(() => millGeometry(), []);
  useEffect(
    () => () => Object.values(shapes).forEach((g) => g.dispose()),
    [shapes],
  );
  useFrame((_, dt) => {
    if (!sails.current || !motion) return;
    // The breeze quickens and eases.
    const t = air.uTime.value;
    sails.current.rotation.z -=
      Math.min(dt, 0.05) *
      (0.52 + 0.2 * Math.sin(t * 0.21) + 0.08 * Math.sin(t * 0.67));
  });
  const { x, z } = world.windmill,
    y = groundHeight(world, x, z + 2);
  return (
    <group position={[x, y, z]} rotation={[0, 0.34, 0]} dispose={null}>
      <mesh
        geometry={shapes.stone}
        material={mats.stone()}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={shapes.plaster}
        material={mats.plaster()}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={shapes.wood}
        material={mats.timber()}
        castShadow
        receiveShadow
      />
      <mesh geometry={shapes.paint} material={mats.paint()} receiveShadow />
      <mesh geometry={shapes.glass} material={mats.window()} />
      <group ref={sails} position={[0, 7.9, 2.78]} rotation={[0, 0, 0.5]}>
        <mesh geometry={shapes.sails} material={mats.timber()} castShadow />
        <mesh geometry={shapes.canvas} material={mats.sail()} castShadow />
      </group>
      <mesh
        position={[0, 0.12, 4.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[6, 5, 1]}
        geometry={flat}
        material={mats.pool()}
        raycast={() => null}
      />
    </group>
  );
}

/** Rows of lavender run up the slope beside the windmill. */
function Lavender({ world }: { world: World }) {
  const bush = useMemo(() => {
    const random = seeded(31),
      parts: Part[] = [];
    for (let i = 0; i < 5; i++)
      parts.push({
        geo: new THREE.PlaneGeometry(0.62, 0.4).translate(0, 0.18, 0),
        turn: [0, i * 0.63, 0],
        color: i % 2 ? "#6d8a58" : "#7f9a66",
      });
    for (let i = 0; i < 15; i++) {
      const a = random() * 6.28,
        r = 0.08 + random() * 0.36,
        spike = new THREE.ConeGeometry(0.06, 0.34, 4, 1, true).translate(
          0,
          0.5,
          0,
        );
      parts.push({
        geo: spike,
        at: [Math.cos(a) * r, random() * 0.12, Math.sin(a) * r],
        turn: [Math.sin(a) * r * 0.9, 0, -Math.cos(a) * r * 0.9],
        color: ["#a487d4", "#8f70c2", "#bda3e6"][i % 3],
      });
    }
    return bake(parts, { shade: (p) => 0.62 + Math.min(1, p.y * 1.4) * 0.45 });
  }, []);
  useEffect(() => () => bush.dispose(), [bush]);
  const items = useMemo(() => {
    const random = seeded(47),
      out: Placement[] = [],
      { x, z } = world.field;
    for (let row = -FIELD[0] + 0.7; row < FIELD[0]; row += 1.35)
      for (let along = -FIELD[1] + 0.5; along < FIELD[1]; along += 0.52) {
        const px = x + row + (random() - 0.5) * 0.14,
          pz = z + along;
        out.push({
          x: px,
          y: groundHeight(world, px, pz) - 0.04,
          z: pz,
          scale: 1 + random() * 0.35,
          turn: random() * 6.28,
          color: "#ffffff",
        });
      }
    return out;
  }, [world]);
  return (
    <Scattered
      geometry={bush}
      material={mats.stalk()}
      items={items}
      shaded={false}
    />
  );
}

const BALLOONS = [
  {
    from: [-22, 21, -150],
    drift: 14,
    size: 5.6,
    colours: ["#e8694f", "#fff1da", "#f2b84b"],
  },
  {
    from: [40, 30, -230],
    drift: 18,
    size: 6.4,
    colours: ["#3f9aa8", "#fff6e4", "#7fc7bb"],
  },
] as const;
function balloonGeometry(colours: readonly string[]) {
  const profile = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14,
      a = -1.12 + t * (Math.PI / 2 + 1.12);
    return new THREE.Vector2(
      Math.max(0.001, Math.cos(a) * (a < 0 ? 1 + a * 0.24 : 1)),
      Math.sin(a) * (a < 0 ? 1.28 : 1),
    );
  });
  const parts: Part[] = Array.from({ length: 12 }, (_, i) => ({
    // Each gore swells a little between its seams.
    geo: new THREE.LatheGeometry(
      profile,
      3,
      (i / 12) * Math.PI * 2,
      Math.PI / 6,
    ),
    color: colours[i % colours.length],
  }));
  parts.push(
    box([0, -1.72, 0], [0.26, 0.2, 0.26], "#a5764a"),
    box([0, -1.61, 0], [0.3, 0.035, 0.3], "#7d5535"),
    ...[-1, 1].flatMap((x) =>
      [-1, 1].map((z) =>
        box([x * 0.17, -1.4, z * 0.17], [0.012, 0.46, 0.012], "#6b4c33", [
          z * 0.2,
          0,
          -x * 0.2,
        ]),
      ),
    ),
  );
  return bake(parts);
}
function Balloons({
  world,
  shift,
}: {
  world: World;
  /** Move the balloons sideways, clear of words on the page. */
  shift: number;
}) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const flames = useRef<(THREE.Sprite | null)[]>([]);
  const shapes = useMemo(
    () => BALLOONS.map((b) => balloonGeometry(b.colours)),
    [],
  );
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes]);
  const middle = (world.minX + world.maxX) / 2;
  useFrame(() => {
    const t = air.uTime.value;
    BALLOONS.forEach((b, i) => {
      const g = groups.current[i],
        f = flames.current[i];
      if (!g || !f) return;
      g.position.set(
        middle + shift + b.from[0] + Math.sin(t * 0.021 + i * 2) * b.drift,
        b.from[1] + shift * 0.2 + Math.sin(t * 0.09 + i * 3) * 1.8,
        b.from[2] + Math.cos(t * 0.017 + i) * 6,
      );
      g.rotation.set(
        Math.sin(t * 0.31 + i) * 0.025,
        t * 0.03 + i,
        Math.sin(t * 0.37 + i) * 0.03,
      );
      // The burner fires in short bursts.
      const burn = Math.max(0, Math.sin(t * 0.62 + i * 2.4) - 0.55) * 2.2;
      f.scale.setScalar(0.001 + burn * (0.8 + 0.14 * Math.sin(t * 31)));
    });
  });
  return (
    <>
      {BALLOONS.map((b, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
          scale={b.size}
          dispose={null}
        >
          <mesh geometry={shapes[i]} material={mats.balloon()} />
          <sprite
            ref={(f) => {
              flames.current[i] = f;
            }}
            position={[0, -1.3, 0]}
            material={mats.flame()}
            raycast={() => null}
          />
        </group>
      ))}
    </>
  );
}

export function Landmarks({
  world,
  motion,
  balloonShift = 0,
}: {
  world: World;
  motion: boolean;
  balloonShift?: number;
}) {
  return (
    <>
      <Windmill world={world} motion={motion} />
      <Lavender world={world} />
      <Balloons world={world} shift={balloonShift} />
    </>
  );
}
