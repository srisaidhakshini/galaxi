import {
  districtDepth,
  districtPosition,
  habitatPosition,
} from "../districtLayout";

export interface Site {
  x: number;
  z: number;
  scale: number;
}
export interface District {
  x: number;
  radius: number;
  sites: Site[];
  /** Centre line of each lane, from the square to the front steps. */
  lanes: [number, number][][];
  /** Lamp posts around the edge of the square. */
  lamps: [number, number][];
  /** Footpath from the square to the bridge; empty when houses fill the gap. */
  track: [number, number][];
  /** Where the footpath crosses the river. */
  bridge: number;
}
export interface River {
  /** Resting line of the water behind the villages. */
  z: number;
  /** Past here the river swings round toward the viewer. */
  bend: number;
}
export interface Spot {
  x: number;
  z: number;
}
export interface World {
  districts: District[];
  minX: number;
  maxX: number;
  halfZ: number;
  river: River;
  windmill: Spot;
  field: Spot;
}
export const PLAZA_RADIUS = 5.1;
/** Meadow stays level this far beyond the village before the hills begin. */
export const LEVEL_MARGIN = 12;

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export const RIVER_SWING = 27;
export const RIVER_SPAN = 36;
/** The bank starts to fall away this far from the middle of the river. */
export const RIVER_BANK = 3.3;
export const WATER_LEVEL = -0.27;
/** Centre line of the river. The land shaders repeat this formula. */
export function riverZ(river: River, x: number) {
  return (
    river.z +
    1.5 * Math.sin(x * 0.085 + 0.6) +
    0.7 * Math.sin(x * 0.21) +
    smooth((x - river.bend) / RIVER_SPAN) * RIVER_SWING
  );
}
export function riverSlope(river: River, x: number) {
  return (riverZ(river, x + 0.25) - riverZ(river, x - 0.25)) * 2;
}
export function riverDistance(river: River, x: number, z: number) {
  return Math.abs(z - riverZ(river, x)) / Math.hypot(1, riverSlope(river, x));
}

/** The widest gap between the houses behind the square, if there is one. */
function placeTrack(
  sites: Site[],
  x: number,
  river: River,
): Pick<District, "track" | "bridge"> {
  const shape = (bridge: number): [number, number][] => {
    const end = riverZ(river, x + bridge) + RIVER_BANK + 0.4,
      start = -PLAZA_RADIUS + 0.3,
      steps = Math.max(6, Math.ceil((start - end) / 0.6));
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return [
        bridge * smooth(t) + Math.sin(t * Math.PI) ** 2 * 0.5,
        start + (end - start) * t,
      ];
    });
  };
  let best = { track: [] as [number, number][], bridge: 0 },
    room = 0.9;
  for (const bridge of [0, 3, -3, 6, -6, 9, -9]) {
    const track = shape(bridge),
      clear = Math.min(
        9,
        ...sites.flatMap((s) =>
          track.map((p) => Math.hypot(p[0] - s.x, p[1] - s.z) - 3.5 * s.scale),
        ),
      );
    // Straight ahead wins unless another way is clearly wider.
    if (clear > room + (room > 0.9 ? 0.8 : 0)) {
      best = { track, bridge };
      room = clear;
    }
  }
  return best;
}

/** A lane with a gentle bend. It meets the square and the steps head-on. */
export function laneCurve(
  plot: number,
  houseScale: number,
): [number, number][] {
  const [x, , z] = habitatPosition(plot);
  const distance = Math.hypot(x, z),
    ux = x / distance,
    uz = z / distance,
    start = PLAZA_RADIUS - 0.35,
    end = distance - 2.45 * houseScale;
  if (end <= start) return [];
  const bend = Math.min(0.55, (end - start) * 0.1) * (plot % 2 ? 1 : -1),
    steps = Math.max(4, Math.ceil((end - start) / 0.5));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps,
      along = start + (end - start) * t,
      side = Math.sin(t * Math.PI) ** 2 * bend;
    return [ux * along - uz * side, uz * along + ux * side];
  });
}

/** Lamps stand in the widest gaps so they never block a lane. */
function placeLamps(lanes: District["lanes"]): District["lamps"] {
  const taken = lanes
    .filter((lane) => lane.length)
    .map((lane) => Math.atan2(lane[0][1], lane[0][0]));
  const gap = (a: number) =>
    Math.min(
      Math.PI,
      ...taken.map((t) =>
        Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))),
      ),
    );
  return [0, 1, 2, 3].map((i) => {
    const base = Math.PI / 4 + (i * Math.PI) / 2,
      angle =
        [0, 0.18, -0.18, 0.36, -0.36]
          .map((shift) => base + shift)
          .find((a) => gap(a) >= 0.24) ?? base;
    return [Math.cos(angle) * 5.55, Math.sin(angle) * 5.55];
  });
}

/** A heading that looks at a front door without a lamp post in the way. */
export function frontView(district: District, x: number, z: number) {
  const door = Math.atan2(-x, -z);
  const clearance = (turn: number) => {
    const dx = Math.sin(door + turn),
      dz = Math.cos(door + turn);
    return Math.min(
      9,
      ...district.lamps.map(([lx, lz]) => {
        const along = (lx - x) * dx + (lz - z) * dz;
        return along > 0 && along < 13
          ? Math.abs((lx - x) * dz - (lz - z) * dx) / (0.35 + along * 0.18)
          : 9;
      }),
    );
  };
  const turns = [0.45, -0.45, 0.3, -0.3, 0.6, -0.6, 0.75, -0.75];
  return (
    door +
    (turns.find((t) => clearance(t) > 1.4) ??
      turns.reduce((a, b) => (clearance(b) > clearance(a) ? b : a)))
  );
}

export function buildWorld(
  projects: { plot: number; houses: { plot: number; scale: number }[] }[],
  maxPlot: number,
): World {
  const plans = projects.map(({ plot, houses }) => {
    const lanes = houses.map((h) => laneCurve(h.plot, h.scale));
    return {
      x: districtPosition(plot, maxPlot)[0],
      radius: districtDepth(Math.max(0, ...houses.map((h) => h.plot))) / 2,
      sites: houses.map((h): Site => {
        const [x, , z] = habitatPosition(h.plot);
        return { x, z, scale: h.scale };
      }),
      lanes,
      lamps: placeLamps(lanes),
    };
  });
  if (!plans.length)
    plans.push({
      x: 0,
      radius: 16,
      sites: [],
      lanes: [],
      lamps: placeLamps([]),
    });
  const minX = Math.min(...plans.map((d) => d.x - d.radius)),
    maxX = Math.max(...plans.map((d) => d.x + d.radius)),
    halfZ = Math.max(...plans.map((d) => d.radius));
  const river = { z: -halfZ - 5.6, bend: maxX + 1 };
  const mill = { x: minX - 1.5, z: 0 };
  mill.z = riverZ(river, mill.x) - 12.5;
  return {
    districts: plans.map((d) => ({ ...d, ...placeTrack(d.sites, d.x, river) })),
    minX,
    maxX,
    halfZ,
    river,
    windmill: mill,
    field: { x: mill.x + 16, z: mill.z - 12 },
  };
}

export function distanceOutside(world: World, x: number, z: number) {
  return Math.hypot(
    Math.max(world.minX - x, 0, x - world.maxX),
    Math.max(Math.abs(z) - world.halfZ, 0),
  );
}

/** Level around the houses, then rolling hills that never block the camera. */
export function groundHeight(world: World, x: number, z: number) {
  const water = riverDistance(world.river, x, z);
  const bed = -0.95 * (1 - smooth((water - 1.5) / (RIVER_BANK - 1.5)));
  return hillHeight(world, x, z) * smooth((water - 3) / 17) + bed;
}
function hillHeight(world: World, x: number, z: number) {
  const d = distanceOutside(world, x, z) - LEVEL_MARGIN;
  if (d <= 0) return 0;
  const roll =
    0.5 +
    0.27 * Math.sin(x * 0.041 + 1.3 * Math.sin(z * 0.023)) +
    0.23 * Math.cos(z * 0.052 + 1.1 * Math.sin(x * 0.031 + 2));
  return Math.min(smooth(d / 120) * (2 + 19 * roll), d * 0.17);
}

/** Half the width and depth of the lavender field. */
export const FIELD: [number, number] = [9.5, 8.5];
/** True when an object of this radius stays off everything already placed. */
export function isOpen(world: World, x: number, z: number, radius: number) {
  if (riverDistance(world.river, x, z) < RIVER_BANK - 0.1 + radius)
    return false;
  const { windmill, field } = world;
  if (Math.hypot(x - windmill.x, z - windmill.z) < 4 + radius) return false;
  if (
    Math.abs(x - field.x) < FIELD[0] + radius &&
    Math.abs(z - field.z) < FIELD[1] + radius
  )
    return false;
  return world.districts.every((d) => {
    const lx = x - d.x;
    return (
      Math.hypot(lx, z) > PLAZA_RADIUS + 0.6 + radius &&
      d.sites.every(
        (s) => Math.hypot(lx - s.x, z - s.z) > 3.5 * s.scale + radius,
      ) &&
      d.lanes.every((lane) =>
        lane.every((p) => Math.hypot(lx - p[0], z - p[1]) > 1 + radius),
      ) &&
      d.track.every((p) => Math.hypot(lx - p[0], z - p[1]) > 0.8 + radius)
    );
  });
}

export interface Planted {
  x: number;
  y: number;
  z: number;
  scale: number;
  turn: number;
  /** 0–1, chooses a colour. */
  tint: number;
}

function inFrontOfMill({ windmill, field }: World, x: number, z: number) {
  return (
    z > field.z - 4 &&
    x > windmill.x - 4 &&
    x < field.x + 11 &&
    z < windmill.z + 9
  );
}
/** Clear ground of this radius near a wished-for spot. */
export function findOpen(
  world: World,
  x: number,
  z: number,
  radius: number,
): Spot | undefined {
  for (let i = 0; i < 160; i++) {
    const a = i * 2.399,
      r = Math.sqrt(i) * 1.1,
      at = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
    if (isOpen(world, at.x, at.z, radius)) return at;
  }
}

/** Shade trees near the houses, thickening into woodland on the hills. */
export function plantTrees(world: World) {
  const round: Planted[] = [],
    pines: Planted[] = [];
  const random = seeded(41);
  const spaced = (x: number, z: number, gap: number) =>
    [...round, ...pines].every((t) => Math.hypot(t.x - x, t.z - z) > gap);
  for (const d of world.districts) {
    for (let i = 0, placed = 0; i < 90 && placed < 13; i++) {
      const angle = i * 2.399 + 0.4,
        r = 10.5 + random() * (d.radius - 6),
        lx = Math.sin(angle) * r,
        z = Math.cos(angle) * r;
      // Keep the usual view across the square open.
      if (z > 6 && Math.abs(lx) < 11) continue;
      if (!isOpen(world, d.x + lx, z, 1.5) || !spaced(d.x + lx, z, 4.2))
        continue;
      placed++;
      round.push({
        x: d.x + lx,
        y: 0,
        z,
        scale: 0.85 + random() * 0.4,
        turn: random() * 6.28,
        tint: random(),
      });
    }
  }
  const width = world.maxX - world.minX,
    count = Math.min(520, Math.round(230 + width * 1.2));
  for (let i = 0; i < count * 4 && round.length + pines.length < count; i++) {
    const reach = 14 + random() ** 1.6 * 130,
      x = world.minX - reach + random() * (width + reach * 2),
      z =
        (world.halfZ + reach) *
        (random() < 0.68 ? -1 : 1) *
        (0.35 + random() * 0.65),
      d = distanceOutside(world, x, z);
    if (d < (z > 0 ? 24 : 7) || !isOpen(world, x, z, 1.6)) continue;
    // Keep the windmill and the lavender in sight from the square.
    if (inFrontOfMill(world, x, z)) continue;
    // Groves, with open pasture between them.
    if (
      Math.sin(x * 0.075 + 1) + Math.cos(z * 0.09 + x * 0.02) <
      random() * 1.1 - 0.35
    )
      continue;
    if (!spaced(x, z, 2.5)) continue;
    const tree = {
      x,
      y: groundHeight(world, x, z) - 0.1,
      z,
      scale: 0.9 + random() * 0.75,
      turn: random() * 6.28,
      tint: random(),
    };
    (random() < 0.3 + Math.min(0.45, d / 160) ? pines : round).push(tree);
  }
  return { round, pines };
}
