import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bake, box, type Part } from "./scene/bake";
import { mats } from "./scene/materials";
import { Bees, Smoke } from "./scene/Life";
import { seeded } from "./scene/layout";

const bulb = new THREE.SphereGeometry(0.06, 10, 8);
const flat = new THREE.PlaneGeometry();
const OAK = "#6f4e37";
const wall = (width: number, depth: number, eave: number, peak: number) => {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0.3);
  s.lineTo(width / 2, 0.3);
  s.lineTo(width / 2, eave);
  s.lineTo(0, peak);
  s.lineTo(-width / 2, eave);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelSegments: 2,
    curveSegments: 1,
  }).translate(0, 0, -depth / 2);
};
const archShape = (width: number, height: number) => {
  const r = width / 2,
    s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, height - r);
  s.absarc(0, height - r, r, 0, Math.PI, false);
  s.closePath();
  return s;
};
/** The lit hallway seen when a door swings open. */
const doorway = () => {
  const g = new THREE.ShapeGeometry(archShape(0.72, 1.68), 10),
    p = g.getAttribute("position"),
    uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, p.getX(i) / 0.72 + 0.5, p.getY(i) / 1.68);
  return g;
};
/** An arched slab, used for the door and its stone surround. */
const arch = (width: number, height: number, depth: number) => {
  return new THREE.ExtrudeGeometry(archShape(width, height), {
    depth,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 1,
    curveSegments: 10,
  });
};
const WINDOWS = [-0.98, 0.98];
// Shade gathers under the eaves and near the ground.
const weathered = (p: THREE.Vector3) =>
  (0.74 + 0.26 * THREE.MathUtils.smoothstep(p.y, 0.25, 1.1)) *
  (1 -
    0.2 *
      THREE.MathUtils.smoothstep(p.y, 1.95, 2.45) *
      Math.min(1, Math.abs(p.x)));

function cottage(color: string, accent: string, variant: number) {
  const random = seeded(variant * 31 + 9);
  const chimney = variant % 2 ? -0.88 : 0.88;

  const plaster = bake([{ geo: wall(2.92, 2.32, 2.37, 3.34), color }], {
    density: 0.34,
    shade: weathered,
  });

  const stoneParts: Part[] = [
    box([0, 0.17, 0], [3.42, 0.36, 2.82], "#b5a78f"),
    box([chimney, 3.2, -0.55], [0.5, 1.5, 0.52], "#c2ad92"),
    box([0, 0.13, 1.72], [1.24, 0.2, 0.62], "#cdbfa3"),
    box([0, 0.05, 2.14], [1.5, 0.12, 0.42], "#d3c6aa"),
    { geo: arch(0.98, 1.98, 0.1), at: [0, 0.24, 1.16], color: "#c0b096" },
  ];
  // Quoins at the corners.
  for (const x of [-1.47, 1.47])
    for (const z of [-1.17, 1.17])
      for (let i = 0; i < 4; i++)
        stoneParts.push(
          box(
            [x, 0.47 + i * 0.24, z],
            i % 2 ? [0.3, 0.2, 0.2] : [0.2, 0.2, 0.3],
            ["#bbaa8f", "#a89a84", "#c7b79a"][Math.floor(random() * 3)],
          ),
        );
  const stone = bake(stoneParts, {
    density: 0.62,
    shade: (p) => 0.72 + 0.34 * THREE.MathUtils.smoothstep(p.y, -0.05, 0.4),
  });

  const beams: Part[] = [
    // Front and back frame.
    ...[1.2, -1.2].flatMap((z) => [
      box([0, 2.3, z], [3.06, 0.15, 0.09], OAK),
      box([0, 2.84, z], [0.13, 0.98, 0.08], OAK),
      box([-0.5, 2.62, z], [0.1, 0.72, 0.07], OAK, [0, 0, -0.62]),
      box([0.5, 2.62, z], [0.1, 0.72, 0.07], OAK, [0, 0, 0.62]),
      box([-1.41, 1.82, z], [0.14, 1.05, 0.1], OAK),
      box([1.41, 1.82, z], [0.14, 1.05, 0.1], OAK),
    ]),
    // Side frame with braces.
    ...[-1.49, 1.49].flatMap((x) => [
      box([x, 2.26, 0], [0.08, 0.15, 2.4], OAK),
      box([x, 1.28, 0], [0.08, 0.12, 2.36], OAK),
      box([x, 0.78, 0], [0.08, 0.92, 0.13], OAK),
      box([x, 1.76, 0.44], [0.08, 0.96, 0.1], OAK),
      box([x, 1.76, -0.44], [0.08, 0.96, 0.1], OAK),
      box([x, 1.76, -0.8], [0.07, 1.06, 0.09], OAK, [0.56, 0, 0]),
      box([x, 1.76, 0.8], [0.07, 1.06, 0.09], OAK, [-0.56, 0, 0]),
    ]),
    // Rafter ends and barge boards.
    ...[-1, 1].flatMap((side) => [
      box([side * 0.86, 2.86, 1.53], [2.14, 0.2, 0.09], "#80583c", [
        0,
        0,
        -side * 0.58,
      ]),
      box([side * 0.86, 2.86, -1.53], [2.14, 0.2, 0.09], "#80583c", [
        0,
        0,
        -side * 0.58,
      ]),
      box([side * 0.85, 2.88, 0], [2.08, 0.12, 2.98], "#59402f", [
        0,
        0,
        -side * 0.58,
      ]),
    ]),
    // Little porch roof over the door.
    box([0, 2.2, 1.46], [1.3, 0.08, 0.6], "#7d563b", [0.34, 0, 0]),
    box([-0.55, 2.02, 1.36], [0.07, 0.42, 0.07], OAK, [0.6, 0, 0]),
    box([0.55, 2.02, 1.36], [0.07, 0.42, 0.07], OAK, [0.6, 0, 0]),
    // Window boxes.
    ...WINDOWS.map((x) => box([x, 1.0, 1.35], [0.82, 0.2, 0.26], "#8d6243")),
  ];
  // Side-yard clutter, different for neighbouring houses.
  if (variant % 3 === 0)
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 4 - row; i++)
        beams.push({
          geo: new THREE.CylinderGeometry(0.11, 0.11, 0.62, 8),
          at: [1.86, 0.12 + row * 0.19, -0.35 + i * 0.23 + row * 0.115],
          turn: [0, 0, Math.PI / 2],
          color: ["#8a6547", "#a07a57", "#7a583d"][(i + row) % 3],
        });
  else
    beams.push(
      {
        geo: new THREE.CylinderGeometry(0.27, 0.24, 0.66, 12),
        at: [1.9, 0.34, 0.5],
        color: "#8b6242",
      },
      box([1.92, 0.22, -0.25], [0.5, 0.42, 0.5], "#a57d55", [0, 0.3, 0]),
    );
  const timber = bake(beams, { density: 0.85 });

  // Barrel tiles in overlapping courses; no two are quite alike.
  const tiles: Part[] = [];
  const tile = new THREE.CylinderGeometry(
    0.17,
    0.195,
    0.47,
    7,
    1,
    true,
    0,
    Math.PI,
  );
  const reds = [
    "#b8674a",
    "#c77a58",
    "#a85a43",
    "#d08c66",
    "#b57050",
    "#9d5744",
  ];
  for (const side of [-1, 1])
    for (let row = 0; row < 6; row++)
      for (let col = 0; col < 10; col++) {
        const along = -0.86 + row * 0.355,
          lift = 0.075 + (5 - row) * 0.004 + random() * 0.018;
        // Position on the slope, then rotate the slope into place.
        const lx = side * along,
          a = -side * 0.58,
          x = side * 0.85 + lx * Math.cos(a) - lift * Math.sin(a),
          y = 2.9 + lx * Math.sin(a) + lift * Math.cos(a);
        const m = new THREE.Matrix4()
          .makeRotationZ(a)
          .multiply(
            new THREE.Matrix4().makeRotationZ(side * (Math.PI / 2 + 0.05)),
          );
        const g = tile.clone();
        // Turn the open half toward the roof.
        g.rotateY(side > 0 ? 0 : Math.PI);
        g.applyMatrix4(m);
        tiles.push({
          geo: g,
          at: [x, y, -1.42 + col * 0.316 + (random() - 0.5) * 0.02],
          color: reds[Math.floor(random() * reds.length)],
        });
      }
  for (let i = 0; i < 9; i++)
    tiles.push({
      geo: new THREE.CylinderGeometry(
        0.15,
        0.17,
        0.4,
        8,
        1,
        true,
        -Math.PI / 2,
        Math.PI,
      ).rotateX(-Math.PI / 2),
      at: [0, 3.46, -1.4 + i * 0.35],
      color: reds[Math.floor(random() * 3)],
    });
  // Chimney cap and pots.
  tiles.push(box([chimney, 3.98, -0.55], [0.64, 0.12, 0.66], "#94806b"), {
    geo: new THREE.CylinderGeometry(0.1, 0.13, 0.3, 10),
    at: [chimney, 4.17, -0.55],
    color: "#b66d4f",
  });
  const roof = bake(tiles, { density: 1.3 });
  tile.dispose();

  const paint: Part[] = [
    // A welcome mat on the top step.
    box([0, 0.24, 1.76], [0.72, 0.025, 0.36], "#a9744a"),
    box([0, 0.245, 1.76], [0.58, 0.025, 0.24], "#c99463"),
    ...WINDOWS.flatMap((x) => [
      box([x, 1.57, 1.21], [0.7, 0.88, 0.08], "#f1e6cf"),
      box([x, 1.57, 1.285], [0.045, 0.72, 0.035], "#fdf4de"),
      box([x, 1.62, 1.285], [0.56, 0.045, 0.035], "#fdf4de"),
      box([x, 1.13, 1.28], [0.8, 0.06, 0.16], "#e6d8bd"),
      ...[-1, 1].flatMap((side) => [
        box([x + side * 0.46, 1.57, 1.23], [0.2, 0.84, 0.06], accent),
        ...[-0.24, 0, 0.24].map((y) =>
          box(
            [x + side * 0.46, 1.57 + y, 1.265],
            [0.14, 0.03, 0.02],
            "#f3ead8",
          ),
        ),
      ]),
    ]),
    // Rear windows look out over the garden.
    ...WINDOWS.flatMap((x) => [
      box([x * 0.76, 1.57, -1.21], [0.7, 0.88, 0.08], "#f1e6cf"),
      box([x * 0.76, 1.57, -1.285], [0.045, 0.72, 0.035], "#fdf4de"),
      box([x * 0.76, 1.62, -1.285], [0.56, 0.045, 0.035], "#fdf4de"),
      box([x * 0.76, 1.12, -1.27], [0.8, 0.06, 0.14], "#e6d8bd"),
      ...[-1, 1].map((side) =>
        box([x * 0.76 + side * 0.46, 1.57, -1.23], [0.18, 0.84, 0.06], accent),
      ),
    ]),
    // Glazing bars on the side windows.
    ...[-1.515, 1.515].flatMap((x) => [
      box([x, 1.76, 0], [0.035, 0.84, 0.045], "#fdf4de"),
      box([x, 1.8, 0], [0.035, 0.045, 0.8], "#fdf4de"),
    ]),
    // Round attic window frame.
    {
      geo: new THREE.TorusGeometry(0.2, 0.04, 6, 20),
      at: [0, 2.68, 1.245],
      color: "#f1e6cf",
    },
  ];
  const painted = bake(paint);

  // The door hangs from its left edge.
  const door = bake([
    { geo: arch(0.72, 1.68, 0.07), at: [0.36, 0, 0], color: accent },
    ...[0.18, 0.36, 0.54].map((x) =>
      box([x, 0.72, 0.088], [0.018, 1.34, 0.012], "#2f3a38"),
    ),
    ...[0.42, 1.2].map((y) =>
      box([0.3, y, 0.092], [0.56, 0.05, 0.02], "#37403d"),
    ),
    ...[0.09, -0.03].map((z): Part => ({
      geo: new THREE.SphereGeometry(0.045, 10, 8),
      at: [0.62, 0.74, z + 0.03],
      color: "#e6bd6d",
    })),
  ]);

  const metal = bake([
    box([0.66, 1.98, 1.32], [0.03, 0.03, 0.2], "#33413f"),
    {
      geo: new THREE.ConeGeometry(0.1, 0.09, 6),
      at: [0.66, 1.93, 1.42],
      color: "#33413f",
    },
    box([0.66, 1.7, 1.42], [0.12, 0.025, 0.12], "#33413f"),
  ]);

  const glass: Part[] = WINDOWS.map((x) => ({
    geo: new THREE.PlaneGeometry(0.54, 0.7),
    at: [x, 1.57, 1.262],
    color: "#ffffff",
  }));
  glass.push(
    ...WINDOWS.map((x) => ({
      geo: new THREE.PlaneGeometry(0.54, 0.7),
      at: [x * 0.76, 1.57, -1.262] as [number, number, number],
      turn: [0, Math.PI, 0] as [number, number, number],
      color: "#ffffff",
    })),
    {
      geo: new THREE.CircleGeometry(0.19, 20),
      at: [0, 2.68, 1.243],
      color: "#ffffff",
    },
    {
      geo: new THREE.PlaneGeometry(0.76, 0.82),
      at: [1.505, 1.76, 0],
      turn: [0, Math.PI / 2, 0],
      color: "#ffffff",
    },
    {
      geo: new THREE.PlaneGeometry(0.76, 0.82),
      at: [-1.505, 1.76, 0],
      turn: [0, -Math.PI / 2, 0],
      color: "#ffffff",
    },
  );
  glass.push({ geo: doorway(), at: [0, 0.3, 1.279], color: "#ffffff" });
  const windows = bake(glass, { keepUv: true });

  // Ivy climbs one corner; the window boxes stay full.
  const greenery: Part[] = [],
    card = new THREE.PlaneGeometry(0.36, 0.36),
    corner = variant % 2 ? 1 : -1;
  for (let i = 0; i < 74; i++) {
    const up = random() ** 1.35 * 2.2,
      wide = (1 - up / 2.7) * 1.2 * random(),
      front = random() < 0.45;
    greenery.push({
      geo: card,
      at: front
        ? [corner * (1.5 - wide * 0.34), 0.28 + up, 1.27 + random() * 0.05]
        : [corner * (1.55 + random() * 0.05), 0.28 + up, 1.15 - wide],
      turn: front
        ? [random() * 0.6 - 0.3, random() * 0.6 - 0.3, random() * 6]
        : [0, corner * (Math.PI / 2) + random() * 0.6 - 0.3, random() * 6],
      color: ["#547f3c", "#6b9446", "#47703a", "#8aa04c"][
        Math.floor(random() * 4)
      ],
    });
  }
  const blooms = [
    ["#f08fa0", "#ffd9d3"],
    ["#f6b84f", "#ffe9a8"],
    ["#b79af0", "#e9dcff"],
    ["#ef7d5f", "#ffc9a8"],
  ][variant % 4];
  for (const x of WINDOWS)
    for (let i = 0; i < 16; i++)
      greenery.push({
        geo: card,
        scale: i < 9 ? 0.72 : 0.42,
        at: [
          x - 0.36 + random() * 0.72,
          1.13 + random() * 0.14 + (i < 9 ? 0 : 0.08),
          1.35 + random() * 0.12,
        ],
        turn: [random() * 1.2 - 0.9, random() * 1.6 - 0.8, random() * 6],
        color: i < 9 ? "#64904a" : blooms[i % 2],
      });
  const yard = garden(variant, random, greenery);
  const plants = bake(greenery, { keepUv: true });
  card.dispose();

  return {
    plaster,
    stone,
    timber,
    roof,
    door,
    ...yard,
    painted,
    metal,
    windows,
    plants,
    chimney,
  };
}

/** Every cottage keeps a small back garden: washing, vegetables or bees. */
function garden(variant: number, random: () => number, greenery: Part[]) {
  const kind = variant % 3,
    parts: Part[] = [],
    stalks: Part[] = [],
    cloth: Part[] = [];
  const paint = ["#f4ead6", "#c9a271", "#dfe5d2"][kind];
  // A picket fence curves round the back.
  const reach = 3,
    count = 31;
  for (let i = 0; i < count; i++) {
    const a = Math.PI * (1.09 + (i / (count - 1)) * 0.82),
      x = Math.cos(a) * reach,
      z = Math.sin(a) * reach,
      turn = Math.PI / 2 - a,
      tall = 0.56 + (i % 5 === 0 ? 0.12 : 0) + random() * 0.03;
    parts.push(
      box([x, tall / 2 - 0.02, z], [0.13, tall, 0.035], paint, [
        0,
        turn,
        (random() - 0.5) * 0.05,
      ]),
      {
        geo: new THREE.ConeGeometry(0.092, 0.1, 4, 1).rotateY(Math.PI / 4),
        at: [x, tall + 0.02, z],
        turn: [0, turn, 0],
        scale: [1, 1, 1],
        color: paint,
      },
    );
    if (i < count - 1) {
      const m = a + (Math.PI * 0.82) / (count - 1) / 2;
      for (const y of [0.17, 0.42])
        parts.push(
          box(
            [Math.cos(m) * (reach - 0.035), y, Math.sin(m) * (reach - 0.035)],
            [0.28, 0.06, 0.03],
            paint,
            [0, Math.PI / 2 - m, 0],
          ),
        );
    }
  }
  const card = new THREE.PlaneGeometry(0.36, 0.36);
  if (kind === 0) {
    // Washing day.
    const z = -2.12;
    for (const x of [-1.5, 1.5])
      parts.push(
        box([x, 0.86, z], [0.08, 1.78, 0.08], "#7a563b"),
        box([x, 1.62, z], [0.07, 0.07, 0.46], "#7a563b"),
      );
    const rope = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return new THREE.Vector3(
        -1.5 + t * 3,
        1.64 - Math.sin(t * Math.PI) * 0.1,
        z,
      );
    });
    parts.push({
      geo: new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(rope),
        16,
        0.011,
        4,
      ),
      color: "#efe4cd",
    });
    const sheet = (
      x: number,
      w: number,
      h: number,
      color: string,
      y = 1.6 - Math.cos((x / 1.5) * 1.57) * 0.1,
    ) => {
      cloth.push({
        geo: new THREE.PlaneGeometry(w, h, 6, 7).translate(0, -h / 2, 0),
        at: [x, y + 0.03, z],
        color,
      });
      for (const end of [-1, 1])
        parts.push(
          box(
            [x + end * (w / 2 - 0.05), y + 0.05, z],
            [0.03, 0.09, 0.04],
            "#c08a52",
          ),
        );
    };
    sheet(-1.02, 0.66, 0.92, "#fff8ea");
    sheet(-0.36, 0.46, 0.5, ["#e98074", "#7fb0c9", "#f0bd62"][variant % 3]);
    sheet(0.16, 0.36, 0.62, "#8fb8a0");
    sheet(0.78, 0.7, 0.8, "#f6d9d0");
    // Sleeves turn the red cloth into a shirt.
    for (const end of [-1, 1])
      cloth.push({
        geo: new THREE.PlaneGeometry(0.2, 0.26, 2, 4).translate(0, -0.13, 0),
        at: [-0.36 + end * 0.3, 1.54, z],
        turn: [0, 0, end * 0.35],
        color: ["#e98074", "#7fb0c9", "#f0bd62"][variant % 3],
      });
    const basket = new THREE.CylinderGeometry(0.24, 0.18, 0.24, 12);
    parts.push(
      { geo: basket, at: [1.12, 0.13, -1.72], color: "#b98a57" },
      {
        geo: new THREE.SphereGeometry(0.2, 10, 6),
        at: [1.12, 0.24, -1.72],
        scale: [1, 0.5, 1],
        color: "#fff6e6",
      },
    );
  } else if (kind === 1) {
    // Raised rows of cabbages, carrots and pumpkins.
    for (const [row, z] of [-1.85, -2.35].entries()) {
      const half = row ? 0.98 : 1.32;
      parts.push(
        box([0, 0.08, z], [half * 2, 0.16, 0.38], "#54392a"),
        box([0, 0.09, z + 0.2], [half * 2 + 0.06, 0.2, 0.05], "#9a714c"),
        box([0, 0.09, z - 0.2], [half * 2 + 0.06, 0.2, 0.05], "#9a714c"),
      );
      for (let x = -half + 0.2; x < half - 0.05; x += 0.33) {
        if (row === 0) {
          for (let k = 0; k < 6; k++) {
            const a = k * 1.05 + random();
            greenery.push({
              geo: card,
              scale: 0.62,
              at: [
                x + Math.cos(a) * 0.08,
                0.24 + (k % 2) * 0.05,
                z + Math.sin(a) * 0.08,
              ],
              turn: [-0.9, a, 0],
              color: k % 2 ? "#9cc47a" : "#77a75e",
            });
          }
          parts.push({
            geo: new THREE.SphereGeometry(0.1, 9, 7),
            at: [x, 0.24, z],
            color: "#c4dc9c",
          });
        } else if (Math.round(x * 10) % 2) {
          for (let k = 0; k < 6; k++)
            parts.push({
              geo: new THREE.SphereGeometry(0.1, 7, 6),
              at: [
                x + Math.cos(k * 1.047) * 0.07,
                0.24,
                z + Math.sin(k * 1.047) * 0.07,
              ],
              scale: [0.8, 1, 0.8],
              color: k % 2 ? "#ee8b3a" : "#e17a2b",
            });
          parts.push(box([x, 0.36, z], [0.035, 0.09, 0.035], "#6c8a45"));
        } else
          for (let k = 0; k < 4; k++)
            greenery.push({
              geo: card,
              scale: 0.7,
              at: [x, 0.28, z],
              turn: [random() * 0.5, k * 0.8, random() * 0.6],
              color: "#6d9d4d",
            });
      }
    }
    // A scarecrow keeps watch.
    parts.push(
      box([1.72, 0.7, -1.95], [0.06, 1.4, 0.06], "#7a563b"),
      box([1.72, 1.05, -1.95], [0.94, 0.05, 0.05], "#7a563b"),
      {
        geo: new THREE.SphereGeometry(0.15, 12, 10),
        at: [1.72, 1.42, -1.95],
        color: "#ecd2a0",
      },
      {
        geo: new THREE.CylinderGeometry(0.27, 0.29, 0.03, 14),
        at: [1.72, 1.51, -1.95],
        turn: [0.1, 0, 0.1],
        color: "#d8ae5c",
      },
      {
        geo: new THREE.ConeGeometry(0.15, 0.24, 12),
        at: [1.73, 1.62, -1.95],
        turn: [0.1, 0, 0.1],
        color: "#d8ae5c",
      },
    );
    cloth.push({
      geo: new THREE.PlaneGeometry(0.52, 0.6, 5, 6).translate(0, -0.3, 0),
      at: [1.72, 1.24, -1.9],
      color: "#b65a4a",
    });
    for (const end of [-1, 1])
      cloth.push({
        geo: new THREE.PlaneGeometry(0.24, 0.24, 3, 3).translate(0, -0.12, 0),
        at: [1.72 + end * 0.36, 1.12, -1.9],
        color: "#c86f5b",
      });
  } else {
    // Sunflowers against the wall, and two busy hives.
    for (let i = 0; i < 8; i++) {
      const x = -1.25 + i * 0.36 + (random() - 0.5) * 0.12,
        z = -1.72 - random() * 0.2,
        h = 1.15 + random() * 0.75,
        nod = -0.25 - random() * 0.3;
      stalks.push(
        {
          geo: new THREE.CylinderGeometry(0.02, 0.028, h, 5),
          at: [x, h / 2, z],
          color: "#6d9446",
        },
        {
          geo: new THREE.CylinderGeometry(0.11, 0.1, 0.05, 12).rotateX(
            -Math.PI / 2,
          ),
          at: [x, h, z - 0.06],
          turn: [nod, Math.PI * 0, 0],
          color: "#6a4327",
        },
      );
      for (let k = 0; k < 13; k++) {
        const a = (k / 13) * 6.283;
        stalks.push({
          geo: new THREE.CircleGeometry(0.075, 6)
            .scale(0.5, 1, 1)
            .translate(0, 0.17, 0)
            .rotateZ(a)
            .rotateY(Math.PI),
          at: [x, h, z - 0.055 - (k % 2) * 0.012],
          turn: [nod, 0, 0],
          color: k % 2 ? "#ffc93f" : "#f7b32b",
        });
      }
      for (const side of [-1, 1])
        stalks.push({
          geo: new THREE.CircleGeometry(0.14, 6)
            .scale(1, 0.55, 1)
            .translate(0.13, 0, 0),
          at: [x, h * (0.4 + (side > 0 ? 0.16 : 0)), z],
          turn: [-0.6, side > 0 ? 0.4 : 2.7, 0.3],
          color: "#6f9a4a",
        });
    }
    for (const x of [-0.95, 0.75]) {
      for (let k = 0; k < 6; k++)
        parts.push({
          geo: new THREE.TorusGeometry(
            0.2 - k * k * 0.0068,
            0.055,
            7,
            16,
          ).rotateX(Math.PI / 2),
          at: [x, 0.36 + k * 0.082, -2.32],
          color: k % 2 ? "#dcb265" : "#cfa154",
        });
      parts.push(
        {
          geo: new THREE.SphereGeometry(0.17, 12, 8),
          at: [x, 0.6, -2.32],
          scale: [1.1, 1.25, 1.1],
          color: "#c4944a",
        },
        {
          geo: new THREE.SphereGeometry(0.055, 8, 6),
          at: [x, 0.42, -2.55],
          scale: [1, 1, 0.5],
          color: "#4a3221",
        },
        box([x, 0.27, -2.32], [0.6, 0.06, 0.5], "#8d6546"),
        ...[-0.22, 0.22].map((s) =>
          box([x + s, 0.12, -2.32], [0.07, 0.26, 0.36], "#7a563b"),
        ),
      );
    }
  }
  return {
    yard: bake(parts, { shade: (p) => 0.78 + Math.min(p.y, 0.6) * 0.38 }),
    stalks: stalks.length ? bake(stalks) : undefined,
    cloth: cloth.length ? bake(cloth, { keepUv: true }) : undefined,
    bees: kind === 2,
  };
}

const VANE = (() => {
  let made: THREE.BufferGeometry | undefined;
  return () =>
    (made ??= bake([
      box([0, 0.26, 0], [0.025, 0.52, 0.025], "#2f3a38"),
      box([0, 0.4, 0], [0.62, 0.022, 0.022], "#2f3a38"),
      {
        geo: new THREE.ConeGeometry(0.055, 0.13, 4).rotateZ(-Math.PI / 2),
        at: [0.36, 0.4, 0],
        color: "#d9a441",
      },
      box([-0.29, 0.4, 0], [0.12, 0.13, 0.014], "#d9a441"),
      // A cockerel, cut from sheet copper.
      {
        geo: new THREE.SphereGeometry(0.1, 10, 8),
        at: [0, 0.58, 0],
        scale: [1.15, 0.85, 0.24],
        color: "#d9a441",
      },
      {
        geo: new THREE.SphereGeometry(0.055, 8, 6),
        at: [0.105, 0.69, 0],
        scale: [1, 1.15, 0.36],
        color: "#d9a441",
      },
      {
        geo: new THREE.ConeGeometry(0.022, 0.06, 4).rotateZ(-Math.PI / 2),
        at: [0.17, 0.69, 0],
        color: "#c0813a",
      },
      {
        geo: new THREE.SphereGeometry(0.034, 6, 5),
        at: [0.105, 0.76, 0],
        scale: [1.1, 0.8, 0.4],
        color: "#b5553f",
      },
      ...[0, 1, 2].map((i): Part => ({
        geo: new THREE.SphereGeometry(0.075, 7, 6),
        at: [-0.12 - i * 0.012, 0.65 + i * 0.045, 0],
        turn: [0, 0, 0.5 + i * 0.45],
        scale: [1.1, 0.34, 0.2],
        color: i % 2 ? "#c0813a" : "#d9a441",
      })),
    ]));
})();

export function ChatHouse({
  position,
  color,
  turn = 0,
  accent = "#6b8680",
  variant = 0,
  smoke = false,
  open = false,
  motion = true,
}: {
  /** Swing the front door open. */
  open?: boolean;
  motion?: boolean;
  position: [number, number, number];
  color: string;
  turn?: number;
  accent?: string;
  variant?: number;
  smoke?: boolean;
}) {
  const house = useMemo(
    () => cottage(color, accent, variant),
    [color, accent, variant],
  );
  useEffect(
    () => () =>
      Object.values(house).forEach((g) => {
        if (g instanceof THREE.BufferGeometry) g.dispose();
      }),
    [house],
  );
  const door = useRef<THREE.Group>(null),
    swing = useRef(0);
  useFrame((_, dt) => {
    if (!door.current) return;
    const goal = open ? -1.85 : 0,
      delta = Math.min(dt, 0.05);
    if (!motion) {
      door.current.rotation.y = goal;
      swing.current = 0;
      return;
    }
    // A light spring, so the door settles with one small rebound.
    swing.current +=
      ((goal - door.current.rotation.y) * 46 - swing.current * 8.5) * delta;
    const next = door.current.rotation.y + swing.current * delta;
    if (next > 0) swing.current *= -0.3;
    door.current.rotation.y = Math.min(0, next);
  });
  return (
    <group position={position} rotation={[0, turn, 0]} dispose={null}>
      <group ref={door} position={[-0.36, 0.3, 1.285]}>
        <mesh
          geometry={house.door}
          material={mats.paint()}
          castShadow
          receiveShadow
        />
      </group>
      <mesh
        geometry={house.yard}
        material={mats.paint()}
        castShadow
        receiveShadow
      />
      {house.stalks && (
        <mesh geometry={house.stalks} material={mats.stalk()} castShadow />
      )}
      {house.cloth && (
        <mesh
          geometry={house.cloth}
          material={mats.cloth()}
          castShadow
          receiveShadow
        />
      )}
      {house.bees && <Bees position={[-0.1, 0.75, -2.4]} />}
      <mesh
        position={[0, 3.5, 1.05]}
        geometry={VANE()}
        material={mats.vane()}
        castShadow
      />
      <mesh
        geometry={house.plaster}
        material={mats.plaster()}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={house.stone}
        material={mats.stone()}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={house.timber}
        material={mats.timber()}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={house.roof}
        material={mats.clay()}
        castShadow
        receiveShadow
      />
      <mesh geometry={house.painted} material={mats.paint()} receiveShadow />
      <mesh geometry={house.metal} material={mats.metal()} />
      <mesh geometry={house.windows} material={mats.window()} />
      <mesh geometry={house.plants} material={mats.leaf()} receiveShadow />
      <mesh
        position={[0.66, 1.81, 1.42]}
        geometry={bulb}
        material={mats.bulb()}
      />
      <sprite
        position={[0.66, 1.81, 1.46]}
        scale={1.15}
        material={mats.halo()}
        raycast={() => null}
      />
      <mesh
        position={[0, 0.03, 2.7]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[4.6, 3.6, 1]}
        geometry={flat}
        material={mats.pool()}
        raycast={() => null}
      />
      {smoke && <Smoke position={[house.chimney, 4.3, -0.55]} />}
    </group>
  );
}
