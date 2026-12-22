import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Vec = [number, number, number];
export interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  at?: Vec;
  turn?: Vec;
  scale?: Vec | number;
}

/** Project texture coordinates by face so grain keeps one real-world size. */
function boxUv(geometry: THREE.BufferGeometry, density: number) {
  const p = geometry.getAttribute("position").array,
    n = geometry.getAttribute("normal").array,
    count = p.length / 3,
    uv = new Float32Array(count * 2);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  // The grain (v) follows the longest side.
  const long = size.x > size.y && size.x > size.z ? 0 : size.z > size.y ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const x = Math.abs(n[i * 3]),
      y = Math.abs(n[i * 3 + 1]),
      z = Math.abs(n[i * 3 + 2]),
      face = x > y && x > z ? 0 : y > z ? 1 : 2;
    let across = face === 0 ? 1 : 0,
      along = face === 2 ? 1 : 2;
    if (across === long) [across, along] = [along, across];
    uv[i * 2] = p[i * 3 + across] * density;
    uv[i * 2 + 1] = p[i * 3 + along] * density;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** Merge many small pieces into one mesh, keeping colours per vertex. */
export function bake(
  parts: Part[],
  {
    density = 0.7,
    shade,
    keepUv = false,
  }: {
    density?: number;
    shade?: (p: THREE.Vector3) => number;
    keepUv?: boolean;
  } = {},
) {
  const point = new THREE.Vector3(),
    colour = new THREE.Color(),
    base = new THREE.Color();
  const baked = parts.map(({ geo, color, at, turn, scale }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (typeof scale === "number") g.scale(scale, scale, scale);
    else if (scale) g.scale(...scale);
    if (!keepUv) boxUv(g, density);
    if (turn) {
      const m = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(...turn),
      );
      g.applyMatrix4(m);
    }
    if (at) g.translate(...at);
    const p = g.getAttribute("position"),
      colours = new Float32Array(p.count * 3);
    base.set(color);
    for (let i = 0; i < p.count; i++) {
      colour.copy(base);
      if (shade) colour.multiplyScalar(shade(point.fromBufferAttribute(p, i)));
      colour.toArray(colours, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    g.clearGroups();
    return g;
  });
  const merged = mergeGeometries(baked)!;
  baked.forEach((g) => g.dispose());
  return merged;
}

/** Corner directions of a rounded cube, shared by every rounded box. */
const corners = new Map<number, Float32Array>();
function cornerSet(steps: number) {
  let set = corners.get(steps);
  if (!set) {
    const sides = steps * 2 + 1,
      cube = new THREE.BoxGeometry(1, 1, 1, sides, sides, sides).toNonIndexed(),
      p = cube.getAttribute("position").array,
      half = 0.5 / sides,
      v = new THREE.Vector3();
    set = new Float32Array(p.length * 2);
    for (let i = 0; i < p.length; i += 3) {
      const s = [Math.sign(p[i]), Math.sign(p[i + 1]), Math.sign(p[i + 2])];
      v.set(
        p[i] - s[0] * half,
        p[i + 1] - s[1] * half,
        p[i + 2] - s[2] * half,
      ).normalize();
      set.set([...s, v.x, v.y, v.z], i * 2);
    }
    cube.dispose();
    corners.set(steps, set);
  }
  return set;
}
/** A box with softened edges. Texture coordinates come from `bake`. */
function roundedBox([w, h, d]: Vec, steps: number, radius: number) {
  const set = cornerSet(steps),
    count = set.length / 6,
    position = new Float32Array(count * 3),
    normal = new Float32Array(count * 3),
    core = [w / 2 - radius, h / 2 - radius, d / 2 - radius];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 3; k++) {
      const n = (normal[i * 3 + k] = set[i * 6 + 3 + k]);
      position[i * 3 + k] = core[k] * set[i * 6 + k] + n * radius;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute(
    "uv",
    new THREE.BufferAttribute(new Float32Array(count * 2), 2),
  );
  return g;
}

const boxes = new Map<string, THREE.BufferGeometry>();
export function box(at: Vec, size: Vec, color: string, turn?: Vec): Part {
  const key = size.join();
  let geo = boxes.get(key);
  if (!geo) {
    const small = Math.min(...size);
    geo = roundedBox(size, small > 0.4 ? 2 : 1, small * 0.16);
    boxes.set(key, geo);
  }
  return { geo, at, color, turn };
}
