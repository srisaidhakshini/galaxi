import * as THREE from "three";

export const moods = ["dawn", "day", "dusk", "night"] as const;
export type Mood = (typeof moods)[number];
export const isMood = (value: unknown): value is Mood =>
  moods.includes(value as Mood);

interface Look {
  zenith: string;
  mid: string;
  horizon: string;
  glow: string;
  cloudLit: string;
  cloudShade: string;
  ridge: string;
  sun: string;
  sunPower: number;
  sunFrom: [number, number, number];
  skyLight: string;
  groundLight: string;
  fill: number;
  night: number;
}

/** Sky colours are display colours, so distant land fades exactly into them. */
export const looks: Record<Mood, Look> = {
  dawn: {
    zenith: "#7ba3d0",
    mid: "#efc9c4",
    horizon: "#fbe3c6",
    glow: "#ffb27a",
    cloudLit: "#fff1df",
    cloudShade: "#d3a9b4",
    ridge: "#9a93b4",
    sun: "#ffcf9e",
    sunPower: 2.9,
    sunFrom: [0.86, 0.36, 0.28],
    skyLight: "#cfd6ee",
    groundLight: "#a58d6a",
    fill: 1.7,
    night: 0.18,
  },
  day: {
    zenith: "#3b82c9",
    mid: "#84bfe8",
    horizon: "#d9ebe9",
    glow: "#fff0c4",
    cloudLit: "#ffffff",
    cloudShade: "#a9c1d8",
    ridge: "#6f9aab",
    sun: "#fff0d2",
    sunPower: 3.0,
    sunFrom: [-0.62, 0.68, 0.42],
    skyLight: "#c4def5",
    groundLight: "#8d8a5a",
    fill: 1.85,
    night: 0,
  },
  dusk: {
    zenith: "#4a5596",
    mid: "#d58a9c",
    horizon: "#f9bd86",
    glow: "#ff9550",
    cloudLit: "#ffc79a",
    cloudShade: "#8a6a96",
    ridge: "#6d5a86",
    sun: "#ffa765",
    sunPower: 2.9,
    sunFrom: [-0.86, 0.27, 0.12],
    skyLight: "#b3a8dc",
    groundLight: "#94705c",
    fill: 1.65,
    night: 0.62,
  },
  night: {
    zenith: "#0c1433",
    mid: "#1d2c58",
    horizon: "#3a4f7c",
    glow: "#7f9fdc",
    cloudLit: "#566a9a",
    cloudShade: "#1c2850",
    ridge: "#1b2747",
    sun: "#9db8f5",
    sunPower: 1.15,
    sunFrom: [-0.5, 0.52, 0.5],
    skyLight: "#5d76b8",
    groundLight: "#2b3350",
    fill: 0.95,
    night: 1,
  },
};

/** Tileable noise: broad cloud, fine cloud, rounded billows, grain. */
function noiseTexture() {
  const size = 256;
  const random = (x: number, y: number, seed: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  // Each grid of random values is worked out once, then looked up.
  const grids: Record<number, Float64Array> = {};
  const grid = (cells: number, seed: number) =>
    (grids[seed * 1000 + cells] ??= Float64Array.from(
      { length: cells * cells },
      (_, i) => random(i % cells, Math.floor(i / cells), seed),
    ));
  const value = (u: number, v: number, cells: number, seed: number) => {
    const x = u * cells,
      y = v * cells,
      x0 = Math.floor(x),
      y0 = Math.floor(y),
      fx = smooth(x - x0),
      fy = smooth(y - y0),
      g = grid(cells, seed),
      at = (i: number, j: number) =>
        g[((y0 + j) % cells) * cells + ((x0 + i) % cells)];
    return (
      (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) +
      (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    );
  };
  const layered = (u: number, v: number, cells: number, seed: number) => {
    let sum = 0,
      weight = 0;
    for (let o = 0; o < 4; o++) {
      const w = 0.5 ** o;
      sum += value(u, v, cells * 2 ** o, seed + o) * w;
      weight += w;
    }
    return sum / weight;
  };
  const billow = (u: number, v: number, cells: number, seed: number) => {
    const x = u * cells,
      y = v * cells,
      x0 = Math.floor(x),
      y0 = Math.floor(y);
    let near = 1;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const cx = x0 + i,
          cy = y0 + j,
          wx = (cx + cells) % cells,
          wy = (cy + cells) % cells;
        near = Math.min(
          near,
          Math.hypot(
            cx + random(wx, wy, seed) - x,
            cy + random(wx, wy, seed + 9) - y,
          ),
        );
      }
    return 1 - near;
  };
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = (y * size + x) * 4;
      pixels[i] = layered(u, v, 4, 1) * 255;
      pixels[i + 1] = layered(u, v, 16, 11) * 255;
      pixels[i + 2] =
        (billow(u, v, 7, 21) * 0.6 +
          billow(u, v, 15, 31) * 0.27 +
          billow(u, v, 31, 41) * 0.13) *
        255;
      pixels[i + 3] = random(x, y, 51) * 255;
    }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const display = (hex: string) =>
  new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

/** One set of uniforms drives the sky, land, plants, water and particles. */
export const air = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uPointScale: { value: 600 },
  /** How far the opening has spread from uBloomAt. Large means fully grown. */
  uBloom: { value: 1e5 },
  uBloomAt: { value: new THREE.Vector2() },
  /** Where haze starts and where it hides everything. */
  uFog: { value: new THREE.Vector2(60, 620) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uCloudLit: { value: new THREE.Color() },
  uCloudShade: { value: new THREE.Color() },
  uRidge: { value: new THREE.Color() },
  uNoise: { value: noiseTexture() },
};
export const light = {
  sun: new THREE.Color(),
  sky: new THREE.Color(),
  ground: new THREE.Color(),
  power: 3,
  fill: 1,
};

const parse = (look: Look) => ({
  zenith: display(look.zenith),
  mid: display(look.mid),
  horizon: display(look.horizon),
  glow: display(look.glow),
  cloudLit: display(look.cloudLit),
  cloudShade: display(look.cloudShade),
  ridge: display(look.ridge),
  sun: new THREE.Color(look.sun),
  sky: new THREE.Color(look.skyLight),
  ground: new THREE.Color(look.groundLight),
  from: new THREE.Vector3(...look.sunFrom).normalize(),
});
const parsed: Record<Mood, ReturnType<typeof parse>> = {
  dawn: parse(looks.dawn),
  day: parse(looks.day),
  dusk: parse(looks.dusk),
  night: parse(looks.night),
};

/** Ease the shared atmosphere toward a mood. amount=1 changes it at once. */
export function blendAtmosphere(mood: Mood, amount: number) {
  const to = parsed[mood],
    look = looks[mood];
  air.uZenith.value.lerp(to.zenith, amount);
  air.uMid.value.lerp(to.mid, amount);
  air.uHorizon.value.lerp(to.horizon, amount);
  air.uGlow.value.lerp(to.glow, amount);
  air.uCloudLit.value.lerp(to.cloudLit, amount);
  air.uCloudShade.value.lerp(to.cloudShade, amount);
  air.uRidge.value.lerp(to.ridge, amount);
  air.uSunDir.value.lerp(to.from, amount).normalize();
  air.uNight.value += (look.night - air.uNight.value) * amount;
  light.sun.lerp(to.sun, amount);
  light.sky.lerp(to.sky, amount);
  light.ground.lerp(to.ground, amount);
  light.power += (look.sunPower - light.power) * amount;
  light.fill += (look.fill - light.fill) * amount;
}
blendAtmosphere("day", 1);

/** The uniforms airGlsl reads. */
export const airShared = {
  uNoise: air.uNoise,
  uTime: air.uTime,
  uNight: air.uNight,
  uBloom: air.uBloom,
  uBloomAt: air.uBloomAt,
};
/** Drifting cloud shade and wind, shared so grass, trees and land agree. */
export const airGlsl = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uNight;
float cloudShade(vec2 p) {
  float n = texture2D(uNoise, p * 0.0065 + uTime * vec2(0.0016, 0.0007)).r;
  return mix(1.0, 0.66, smoothstep(0.5, 0.66, n) * (1.0 - uNight));
}
uniform float uBloom;
uniform vec2 uBloomAt;
// Plants spring up as the opening wave reaches them, with a little overshoot.
float grown(vec2 p) {
  float t = clamp((uBloom - length(p - uBloomAt)) / (5.0 + uBloom * 0.22), 0.0, 1.0) - 1.0;
  return 1.0 + t * t * (2.7 * t + 1.7);
}
float gust(vec2 p) {
  return texture2D(uNoise, p * 0.016 - uTime * vec2(0.021, 0.012)).r * 2.0 - 1.0;
}
`;
