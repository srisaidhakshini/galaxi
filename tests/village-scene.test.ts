import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWorld,
  distanceOutside,
  findOpen,
  frontView,
  groundHeight,
  isOpen,
  laneCurve,
  plantTrees,
  riverDistance,
  riverZ,
  LEVEL_MARGIN,
  PLAZA_RADIUS,
  RIVER_BANK,
  WATER_LEVEL,
} from "../src/scene/layout.ts";
import { habitatPosition } from "../src/districtLayout.ts";

const houses = (count: number, scale = 1) =>
  Array.from({ length: count }, (_, plot) => ({ plot, scale }));

test("lanes run from the square to each front step", () => {
  for (const { plot, scale } of houses(8, 1.45)) {
    const lane = laneCurve(plot, scale),
      [x, , z] = habitatPosition(plot);
    if (!lane.length) continue;
    assert.ok(Math.hypot(...lane[0]) <= PLAZA_RADIUS);
    const [ex, ez] = lane.at(-1)!;
    assert.ok(Math.abs(Math.hypot(ex - x, ez - z) - 2.45 * scale) < 1e-6);
  }
});

test("ground stays level under every village and hills stay below the camera", () => {
  const world = buildWorld(
    [
      { plot: 0, houses: houses(5) },
      { plot: 1, houses: houses(2) },
    ],
    4,
  );
  for (const d of world.districts)
    for (const s of d.sites)
      assert.equal(groundHeight(world, d.x + s.x, s.z), 0);
  // The lowest camera sits 0.209 above the ground per unit of distance.
  const slope = Math.cos(1.36);
  for (let a = 0; a < 6.28; a += 0.2)
    for (let r = 10; r < 500; r += 15) {
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      const outside = Math.max(0, distanceOutside(world, x, z) - LEVEL_MARGIN);
      assert.ok(groundHeight(world, x, z) <= outside * slope);
    }
});

test("trees never stand on a house, lane or the square, and planting is stable", () => {
  const plan = [{ plot: 0, houses: houses(8, 1.2) }];
  const world = buildWorld(plan, 7),
    trees = plantTrees(world);
  assert.ok(trees.round.length > 50);
  for (const t of [...trees.round, ...trees.pines])
    assert.ok(isOpen(world, t.x, t.z, 1), `blocked at ${t.x}, ${t.z}`);
  assert.deepEqual(plantTrees(buildWorld(plan, 7)), trees);
});

test("an empty workspace still has a square to show", () => {
  const world = buildWorld([], 0);
  assert.equal(world.districts.length, 1);
  assert.ok(plantTrees(world).round.length > 0);
});

test("lamps keep off the lanes and out of the view of each door", () => {
  for (const count of [1, 2, 3, 4]) {
    const [d] = buildWorld([{ plot: 0, houses: houses(count) }], 3).districts;
    for (const [lx, lz] of d.lamps)
      for (const lane of d.lanes)
        for (const [x, z] of lane)
          assert.ok(Math.hypot(lx - x, lz - z) > 0.75, "lamp blocks a lane");
    for (const { x, z } of d.sites) {
      const heading = frontView(d, x, z),
        dx = Math.sin(heading),
        dz = Math.cos(heading);
      for (const [lx, lz] of d.lamps) {
        const along = (lx - x) * dx + (lz - z) * dz;
        if (along > 0 && along < 11)
          assert.ok(Math.abs((lx - x) * dz - (lz - z) * dx) > 0.7);
      }
    }
  }
});

test("the river runs behind every village, in a bed below the banks", () => {
  for (const count of [0, 1, 4, 9]) {
    const world = buildWorld([{ plot: 0, houses: houses(count, 1.4) }], 8);
    for (let x = world.minX - 60; x < world.maxX + 90; x += 1.5) {
      const z = riverZ(world.river, x);
      assert.ok(groundHeight(world, x, z) < WATER_LEVEL - 0.3, "dry river bed");
      if (x < world.maxX) assert.ok(z < -world.halfZ, "river in the village");
    }
    for (const d of world.districts)
      for (const s of d.sites)
        assert.ok(
          riverDistance(world.river, d.x + s.x, s.z) > RIVER_BANK + 3.5,
        );
  }
});

test("the footpath reaches the bridge without crossing a house", () => {
  for (const count of [0, 1, 2, 3, 4, 6, 9]) {
    const world = buildWorld([{ plot: 0, houses: houses(count) }], 8),
      [d] = world.districts;
    for (const [x, z] of d.track)
      for (const s of d.sites)
        assert.ok(Math.hypot(x - s.x, z - s.z) > 3.5 * s.scale);
    if (count <= 4) {
      assert.ok(d.track.length > 0, `no footpath with ${count} houses`);
      const [x, z] = d.track.at(-1)!;
      assert.ok(Math.abs(x - d.bridge) < 1e-6);
      assert.ok(riverDistance(world.river, x, z) < RIVER_BANK + 1);
    }
  }
});

test("animals can find open ground beside a busy village", () => {
  const world = buildWorld([{ plot: 0, houses: houses(9, 1.3) }], 8);
  const at = findOpen(world, -5, 13, 2.5);
  assert.ok(at && isOpen(world, at.x, at.z, 2.5));
});
