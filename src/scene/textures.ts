import * as THREE from "three";

/** Tileable surfaces are drawn once in memory; no image downloads. */
type Sample = { height: number; tone: number };
const SIZE = 256;
const hash = (x: number, y: number, seed = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 91.3) * 43758.5453;
  return n - Math.floor(n);
};
/** Each grid of random values is worked out once, then looked up. */
const grids = new Map<number, Float64Array>();
function grid(cu: number, cv: number, seed: number) {
  const key = (seed * 1024 + cu) * 1024 + cv;
  let g = grids.get(key);
  if (!g) {
    g = new Float64Array(cu * cv);
    for (let y = 0; y < cv; y++)
      for (let x = 0; x < cu; x++) g[y * cu + x] = hash(x, y, seed);
    grids.set(key, g);
  }
  return g;
}
function noise(u: number, v: number, cu: number, cv = cu, seed = 0) {
  const x = u * cu,
    y = v * cv,
    x0 = Math.floor(x),
    y0 = Math.floor(y),
    s = (t: number) => t * t * (3 - 2 * t),
    fx = s(x - x0),
    fy = s(y - y0),
    g = grid(cu, cv, seed),
    at = (i: number, j: number) =>
      g[((((y0 + j) % cv) + cv) % cv) * cu + ((((x0 + i) % cu) + cu) % cu)];
  return (
    (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) +
    (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
  );
}
const step = (a: number, b: number, t: number) => {
  const c = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return c * c * (3 - 2 * c);
};

function surface(paint: (u: number, v: number) => Sample, depth: number) {
  const heights = new Float32Array(SIZE * SIZE),
    colour = new Uint8Array(SIZE * SIZE * 4),
    normal = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const s = paint(x / SIZE, y / SIZE),
        i = y * SIZE + x;
      heights[i] = s.height;
      const c = Math.max(0, Math.min(255, s.tone * 255));
      colour[i * 4] = colour[i * 4 + 1] = colour[i * 4 + 2] = c;
      colour[i * 4 + 3] = 255;
    }
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const at = (dx: number, dy: number) =>
        heights[((y + dy + SIZE) % SIZE) * SIZE + ((x + dx + SIZE) % SIZE)];
      const nx = (at(-1, 0) - at(1, 0)) * depth,
        ny = (at(0, -1) - at(0, 1)) * depth,
        l = Math.hypot(nx, ny, 1);
      const o = (y * SIZE + x) * 4;
      normal[o] = (nx / l) * 127 + 128;
      normal[o + 1] = (ny / l) * 127 + 128;
      normal[o + 2] = (1 / l) * 127 + 128;
      normal[o + 3] = 255;
    }
  const texture = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const map = new THREE.DataTexture(data, SIZE, SIZE);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    if (srgb) map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    return map;
  };
  return { map: texture(colour, true), normalMap: texture(normal, false) };
}

export const plaster = () =>
  surface((u, v) => {
    const broad = noise(u, v, 4, 4, 1),
      trowel = noise(u, v, 9, 26, 2),
      grit = noise(u, v, 90, 90, 3);
    const height = broad * 0.7 + trowel * 0.3 + grit * 0.16;
    return { height, tone: 0.89 + broad * 0.08 + trowel * 0.03 };
  }, 1.5);

export const timber = () =>
  surface((u, v) => {
    const warp = noise(u, v, 4, 2, 4) * 0.12,
      grain = noise(u + warp, v, 34, 3, 5),
      fine = noise(u + warp, v, 90, 5, 6),
      split = step(0.8, 0.95, noise(u + warp, v, 22, 2, 7));
    const height = grain * 0.7 + fine * 0.35 - split * 0.9;
    return { height, tone: 0.72 + grain * 0.2 + fine * 0.1 - split * 0.26 };
  }, 2.6);

/** Rough coursed stone with recessed mortar. */
export const masonry = () =>
  surface((u, v) => {
    const rows = 6,
      row = Math.floor(v * rows),
      wobble = (noise(u, v, 12, 12, 8) - 0.5) * 0.035,
      columns = 4,
      cu = (u + wobble) * columns + (row % 2) * 0.5 + hash(row, 2) * 0.2,
      column = Math.floor(cu),
      fx = cu - column,
      fy = (v + wobble) * rows - row,
      edge = Math.min(fx * 1.5, (1 - fx) * 1.5, fy, 1 - fy),
      face = step(0.03, 0.2, edge),
      rough = noise(u, v, 32, 32, 9),
      id = hash(((column % columns) + columns) % columns, row, 3);
    return {
      height: face * (1.6 + id * 0.6) + rough * 0.7,
      tone: 0.52 + face * (0.24 + id * 0.2) + rough * 0.1,
    };
  }, 2.4);

export const clay = () =>
  surface((u, v) => {
    const broad = noise(u, v, 7, 7, 12),
      grit = noise(u, v, 60, 60, 13),
      lichen = step(0.68, 0.84, noise(u, v, 14, 14, 14));
    return {
      height: broad * 0.4 + grit * 0.4 + lichen * 0.3,
      tone: 0.76 + broad * 0.16 + grit * 0.1 - lichen * 0.12,
    };
  }, 1.8);

function canvas(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const c = el.getContext("2d")!;
  draw(c);
  const map = new THREE.CanvasTexture(el);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** A spray of leaves; instance colours make it oak, blossom or ivy. */
export const leaves = () =>
  canvas(128, (c) => {
    for (let i = 0; i < 30; i++) {
      const a = i * 2.399,
        r = Math.sqrt(i / 30) * 45,
        tone = 165 + Math.floor(hash(i, 1) * 88);
      c.save();
      c.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      c.rotate(a + hash(i, 2) * 1.6);
      c.fillStyle = `rgb(${tone},${tone},${tone - 18})`;
      c.beginPath();
      c.moveTo(-15, 0);
      c.quadraticCurveTo(-2, -11, 15, 0);
      c.quadraticCurveTo(-2, 11, -15, 0);
      c.fill();
      c.strokeStyle = `rgba(90,90,70,.35)`;
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(-12, 0);
      c.lineTo(12, 0);
      c.stroke();
      c.restore();
    }
  });

/** A lit room behind half-drawn curtains. */
export const room = () =>
  canvas(128, (c) => {
    const glow = c.createRadialGradient(64, 46, 6, 64, 64, 92);
    glow.addColorStop(0, "#fff3cf");
    glow.addColorStop(0.45, "#ffcf83");
    glow.addColorStop(1, "#c9783f");
    c.fillStyle = glow;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#8f5531";
    c.fillRect(40, 92, 48, 36);
    c.fillStyle = "#7d4b2d";
    c.beginPath();
    c.arc(64, 84, 9, 0, 7);
    c.fill();
    for (const side of [0, 1]) {
      c.save();
      if (side) {
        c.translate(128, 0);
        c.scale(-1, 1);
      }
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i % 2 ? "#f3dfbd" : "#e2c69c";
        c.beginPath();
        c.moveTo(i * 9, 0);
        c.lineTo(i * 9 + 9, 0);
        c.lineTo(i * 5 + 5, 128);
        c.lineTo(i * 5, 128);
        c.fill();
      }
      c.restore();
    }
  });

export const softSpot = () =>
  canvas(64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,.42)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
