import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { air } from "./atmosphere";
import { seeded, type World } from "./layout";

const round = /* glsl */ `
uniform float uTime, uNight, uPointScale;
attribute vec4 seed;
varying float vAlpha;
varying float vSeed;
`;
function particles(
  vertex: string,
  fragment: string,
  blending: THREE.Blending = THREE.NormalBlending,
) {
  return new THREE.ShaderMaterial({
    uniforms: air,
    vertexShader: `${round}\nvoid main() {\n${vertex}\n}`,
    fragmentShader: `uniform float uNight, uTime;\nuniform vec3 uHorizon, uCloudLit, uGlow;\nvarying float vAlpha;\nvarying float vSeed;\nvoid main() {\nfloat d = length(gl_PointCoord - 0.5) * 2.0;\n${fragment}\n}`,
    transparent: true,
    depthWrite: false,
    blending,
    toneMapped: false,
  });
}
/** position holds each particle's home; seed holds four random values. */
function cloud(
  count: number,
  place: (random: () => number) => [number, number, number],
  seed: number,
) {
  const random = seeded(seed),
    position = new Float32Array(count * 3),
    seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    position.set(place(random), i * 3);
    seeds.set([random(), random(), random(), random()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  return g;
}
function lazy<T>(make: () => T) {
  let value: T | undefined;
  return () => (value ??= make());
}

const smokeMaterial = lazy(() =>
  particles(
    /* glsl */ `
    float life = fract(uTime * 0.11 + seed.x);
    vec3 p = position;
    p.y += life * 3.4;
    p.x += life * life * 1.5 + sin(uTime * 0.7 + seed.y * 6.3 + life * 4.0) * 0.16 * life;
    p.z += (seed.z - 0.5) * life * 0.9;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.3 + life * 1.15) * uPointScale / -mv.z;
    vAlpha = smoothstep(0.0, 0.12, life) * (1.0 - life) * (1.0 - life);
    vSeed = seed.w;`,
    /* glsl */ `
    float a = smoothstep(1.0, 0.0, d) * vAlpha * 0.5;
    vec3 c = mix(vec3(0.94, 0.93, 0.92), uCloudLit * 0.9, 0.6 - uNight * 0.3);
    gl_FragColor = vec4(c, a);`,
  ),
);
const smokeCloud = lazy(() => cloud(14, () => [0, 0, 0], 61));
export function Smoke({ position }: { position: [number, number, number] }) {
  return (
    <points
      position={position}
      geometry={smokeCloud()}
      material={smokeMaterial()}
      frustumCulled={false}
      dispose={null}
      raycast={() => null}
    />
  );
}

const beeMaterial = lazy(() =>
  particles(
    /* glsl */ `
    float t = uTime * (1.3 + seed.x * 1.1) + seed.y * 40.0;
    vec3 p = position + vec3(sin(t) * 0.8, sin(t * 1.7 + seed.z * 6.0) * 0.32, cos(t * 1.3 + seed.w * 6.0) * 0.5);
    p += 0.035 * vec3(sin(uTime * 23.0 + seed.x * 30.0), cos(uTime * 27.0 + seed.y * 30.0), 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = 0.075 * uPointScale / -mv.z;
    vAlpha = 1.0 - smoothstep(0.35, 0.7, uNight);
    vSeed = seed.w;`,
    /* glsl */ `
    float stripe = step(0.5, fract(gl_PointCoord.x * 2.5));
    vec3 c = mix(vec3(0.98, 0.74, 0.18), vec3(0.2, 0.13, 0.08), stripe);
    gl_FragColor = vec4(c, smoothstep(1.0, 0.7, d) * vAlpha);`,
  ),
);
const beeCloud = lazy(() =>
  cloud(12, (r) => [(r() - 0.5) * 1.2, (r() - 0.5) * 0.4, 0], 66),
);
export function Bees({ position }: { position: [number, number, number] }) {
  return (
    <points
      position={position}
      geometry={beeCloud()}
      material={beeMaterial()}
      frustumCulled={false}
      dispose={null}
      raycast={() => null}
    />
  );
}

const sprayMaterial = lazy(() =>
  particles(
    /* glsl */ `
    // Upper jet, then a curtain that spills from the raised bowl.
    float jet = step(seed.w, 0.42);
    float life = fract(uTime * (0.62 + seed.y * 0.14) + seed.x);
    float a = seed.z * 6.2831853;
    float r = mix(0.76 + life * 0.42, life * 0.62, jet);
    float y = mix(1.5 - life * life * 1.12, 1.72 + life * 2.7 - life * life * 2.95, jet);
    vec4 mv = modelViewMatrix * vec4(cos(a) * r, y, sin(a) * r, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.05 + seed.y * 0.05) * uPointScale / -mv.z;
    vAlpha = smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.85, life);
    vSeed = seed.w;`,
    /* glsl */ `
    float a = smoothstep(1.0, 0.25, d) * vAlpha * 0.8;
    vec3 c = mix(vec3(0.9, 0.98, 1.0), vec3(1.0, 0.86, 0.66), uNight * 0.55) * (1.0 - uNight * 0.15);
    gl_FragColor = vec4(c, a);`,
  ),
);
const sprayCloud = lazy(() => cloud(260, () => [0, 0, 0], 62));
export function Spray() {
  return (
    <points
      geometry={sprayCloud()}
      material={sprayMaterial()}
      frustumCulled={false}
      dispose={null}
      raycast={() => null}
    />
  );
}

/** Pollen by day, fireflies after sunset. */
const moteMaterial = lazy(() =>
  particles(
    /* glsl */ `
    float t = uTime * (0.16 + seed.x * 0.14);
    vec3 p = position;
    p += vec3(sin(t * 2.1 + seed.y * 6.3) * 1.6, sin(t * 3.0 + seed.z * 6.3) * 0.5, cos(t * 1.7 + seed.w * 6.3) * 1.6);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = mix(0.055, 0.2, uNight) * uPointScale / -mv.z;
    float blink = smoothstep(0.1, 0.9, sin(uTime * (0.8 + seed.x) + seed.y * 40.0));
    vAlpha = mix(0.35, blink, smoothstep(0.4, 0.8, uNight));
    vSeed = seed.w;`,
    /* glsl */ `
    float core = smoothstep(0.34, 0.0, d);
    float glow = pow(max(1.0 - d, 0.0), 2.5) * 0.6 * uNight;
    vec3 c = mix(vec3(1.0, 0.95, 0.78), vec3(1.0, 0.88, 0.38), uNight);
    gl_FragColor = vec4(c, (core + glow) * vAlpha);`,
    THREE.AdditiveBlending,
  ),
);

const birdMaterial = lazy(
  () =>
    new THREE.ShaderMaterial({
      uniforms: air,
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: /* glsl */ `
      uniform float uTime, uNight;
      attribute vec4 seed;
      varying float vAlpha;
      void main() {
        float a = uTime * (0.075 + seed.x * 0.02) + seed.y * 1.3 + floor(seed.w * 2.0) * 2.7;
        float r = 21.0 + seed.z * 9.0;
        vec3 home = vec3(cos(a) * r * 1.5, 9.5 + seed.x * 4.5 + sin(uTime * 0.4 + seed.y * 6.0) * 0.7, sin(a) * r - 12.0);
        // Beat for a while, then glide.
        float effort = smoothstep(-0.2, 0.5, sin(uTime * 0.7 + seed.z * 12.0));
        float flap = sin(uTime * 8.5 + seed.y * 20.0) * mix(0.12, 0.62, effort) + 0.14;
        vec3 p = position * 1.15;
        p.y += abs(p.x) * flap;
        float heading = -a;
        p.xz = mat2(cos(heading), sin(heading), -sin(heading), cos(heading)) * p.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(home + p, 1.0);
        vAlpha = 1.0 - smoothstep(0.5, 0.9, uNight);
      }`,
      fragmentShader: /* glsl */ `
      uniform vec3 uRidge;
      varying float vAlpha;
      void main() { gl_FragColor = vec4(uRidge * 0.42, vAlpha); }`,
    }),
);
function flock(count: number) {
  const bird = [
      [0, 0, 0.24],
      [0, 0, -0.16],
      [0.36, 0, 0.02],
      [0.36, 0, 0.02],
      [0, 0, -0.16],
      [0.72, 0, -0.16],
      [0, 0, 0.24],
      [-0.36, 0, 0.02],
      [0, 0, -0.16],
      [-0.36, 0, 0.02],
      [-0.72, 0, -0.16],
      [0, 0, -0.16],
      [0, 0, -0.12],
      [0.09, 0, -0.38],
      [-0.09, 0, -0.38],
    ].flat(),
    random = seeded(77),
    position: number[] = [],
    seeds: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = [random(), random(), random(), random()];
    position.push(...bird);
    for (let v = 0; v < bird.length / 3; v++) seeds.push(...s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 4));
  return g;
}

/** Butterflies loop between the flower beds and settle at night. */
const butterflyMaterial = lazy(
  () =>
    new THREE.ShaderMaterial({
      uniforms: air,
      side: THREE.DoubleSide,
      transparent: true,
      toneMapped: false,
      vertexShader: /* glsl */ `
      uniform float uTime, uNight;
      attribute vec4 seed;
      attribute vec3 home;
      varying vec3 vColor;
      varying vec2 vWing;
      varying float vAlpha;
      void main() {
        float t = uTime * (0.34 + seed.x * 0.22) + seed.y * 60.0;
        vec3 way = vec3(sin(t) + 0.5 * sin(t * 2.3 + seed.z * 6.0), 0.0, cos(t * 0.8) + 0.5 * cos(t * 1.9 + seed.w * 6.0));
        vec3 ahead = vec3(cos(t) + 1.15 * cos(t * 2.3 + seed.z * 6.0), 0.0, -0.8 * sin(t * 0.8) - 0.95 * sin(t * 1.9 + seed.w * 6.0));
        float a = atan(ahead.x, ahead.z);
        float flap = abs(sin(uTime * (11.0 + seed.x * 5.0) + seed.w * 20.0)) * 1.25 - 0.1;
        vec3 p = position;
        vWing = p.xz;
        float x = p.x;
        p.x = x * cos(flap);
        p.y = abs(x) * sin(flap);
        p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
        vec3 at = home + way * 1.5;
        at.y += 0.35 + sin(t * 2.7) * 0.28 + abs(sin(uTime * 5.5 + seed.y * 9.0)) * 0.07;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at + p * (0.72 + seed.z * 0.4), 1.0);
        vColor = seed.w < 0.3 ? vec3(1.0, 0.62, 0.22) : seed.w < 0.55 ? vec3(0.45, 0.68, 1.0) : seed.w < 0.8 ? vec3(1.0, 0.93, 0.6) : vec3(0.96, 0.58, 0.76);
        vAlpha = 1.0 - smoothstep(0.35, 0.7, uNight);
      }`,
      fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying vec2 vWing;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.02) discard;
        float edge = smoothstep(0.09, 0.13, length(vWing));
        gl_FragColor = vec4(mix(vColor, vColor * 0.28, max(edge, step(abs(vWing.x), 0.008))), vAlpha);
      }`,
    }),
);
function butterflies(world: World) {
  const random = seeded(93),
    position: number[] = [],
    seeds: number[] = [],
    homes: number[] = [];
  // Two wings, each a pair of rounded triangles.
  const wing = [
    [0, 0.02],
    [0.13, 0.12],
    [0.12, 0.0],
    [0, 0.02],
    [0.12, 0.0],
    [0, -0.03],
    [0, -0.01],
    [0.1, -0.02],
    [0.07, -0.11],
  ];
  for (const d of world.districts)
    for (let i = 0; i < 16; i++) {
      const a = random() * 6.28,
        r = i < 7 ? 3.8 : 6 + random() * 7,
        home = [
          d.x + (i < 7 ? (random() - 0.5) * 2 : Math.cos(a) * r),
          i < 7 ? 0.5 : 0.35,
          i < 7 ? (i % 2 ? 3.8 : -3.8) : Math.sin(a) * r,
        ],
        s = [random(), random(), random(), random()];
      for (const side of [-1, 1])
        for (const [x, z] of wing) {
          position.push(x * side, 0, z);
          seeds.push(...s);
          homes.push(...home);
        }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 4));
  g.setAttribute("home", new THREE.Float32BufferAttribute(homes, 3));
  return g;
}

/** Leaves and blossom let go of the trees and tumble down on the breeze. */
const leafMaterial = lazy(
  () =>
    new THREE.ShaderMaterial({
      uniforms: air,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
      uniform float uTime, uPointScale, uNight;
      attribute vec4 seed;
      attribute vec3 tint;
      varying vec3 vTint;
      varying float vSpin, vAlpha;
      void main() {
        float life = fract(uTime * (0.07 + seed.x * 0.04) + seed.y);
        vec3 p = position;
        float drop = life * (p.y - 0.05);
        p.y -= drop;
        p.x += life * 2.6 + sin(life * 15.0 + seed.z * 6.0) * 0.5;
        p.z += life * 1.3 + cos(life * 12.0 + seed.w * 6.0) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.13 + seed.w * 0.07) * uPointScale / -mv.z;
        vTint = tint * mix(1.0, 0.4, uNight);
        vSpin = uTime * (1.4 + seed.z * 2.0) + seed.x * 20.0;
        vAlpha = smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.92, life);
      }`,
      fragmentShader: /* glsl */ `
      varying vec3 vTint;
      varying float vSpin, vAlpha;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float s = sin(vSpin), c = cos(vSpin);
        q = mat2(c, s, -s, c) * q;
        q.y /= 0.3 + 0.7 * abs(sin(vSpin * 0.63));
        float shape = length(q * vec2(1.0, 1.9)) * 2.0;
        gl_FragColor = vec4(vTint * (0.85 + 0.3 * abs(s)), smoothstep(1.0, 0.8, shape) * vAlpha);
      }`,
    }),
);
export function FallingLeaves({
  trees,
}: {
  trees: {
    x: number;
    z: number;
    scale: number;
    color: THREE.ColorRepresentation;
  }[];
}) {
  const geometry = useMemo(() => {
    const random = seeded(35),
      position: number[] = [],
      seeds: number[] = [],
      tints: number[] = [],
      color = new THREE.Color();
    for (const t of trees) {
      color.set(t.color).convertLinearToSRGB();
      const blossom = color.b > 0.6;
      for (let i = 0; i < (blossom ? 26 : 5); i++) {
        const a = random() * 6.28,
          r = Math.sqrt(random()) * 1.4 * t.scale;
        position.push(
          t.x + Math.cos(a) * r,
          (1.6 + random() * 1.4) * t.scale,
          t.z + Math.sin(a) * r,
        );
        seeds.push(random(), random(), random(), random());
        tints.push(color.r, color.g, color.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 4));
    g.setAttribute("tint", new THREE.Float32BufferAttribute(tints, 3));
    return g;
  }, [trees]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points
      geometry={geometry}
      material={leafMaterial()}
      frustumCulled={false}
      dispose={null}
      raycast={() => null}
    />
  );
}

export function Wildlife({ world }: { world: World }) {
  const flutter = useMemo(() => butterflies(world), [world]);
  useEffect(() => () => flutter.dispose(), [flutter]);
  const birds = useMemo(() => flock(11), []);
  const motes = useMemo(() => {
    const width = world.maxX - world.minX;
    return cloud(
      Math.min(420, Math.round(width * 2.6)),
      (random) => [
        world.minX + random() * width,
        0.5 + random() * 2.4,
        (random() - 0.5) * world.halfZ * 2.1,
      ],
      63,
    );
  }, [world]);
  useEffect(() => () => birds.dispose(), [birds]);
  useEffect(() => () => motes.dispose(), [motes]);
  return (
    <>
      {world.districts.map((d) => (
        <mesh
          key={d.x}
          position={[d.x, 0, 0]}
          geometry={birds}
          material={birdMaterial()}
          frustumCulled={false}
          dispose={null}
        />
      ))}
      <mesh
        geometry={flutter}
        material={butterflyMaterial()}
        frustumCulled={false}
        dispose={null}
        raycast={() => null}
      />
      <points
        geometry={motes}
        material={moteMaterial()}
        frustumCulled={false}
        dispose={null}
      />
    </>
  );
}

/** Basin water: soft depth, moving ripples, sky reflection and sun glints. */
const waterMaterial = lazy(
  () =>
    new THREE.ShaderMaterial({
      uniforms: air,
      toneMapped: false,
      vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vPlan;
      void main() {
        vPlan = position.xy;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
      fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uNight;
      uniform vec3 uSunDir, uMid, uHorizon, uGlow;
      varying vec3 vWorld;
      varying vec2 vPlan;
      float wave(vec2 p) {
        float r = length(p);
        float rings = sin(r * 17.0 - uTime * 5.0) * 0.028 * smoothstep(1.9, 0.7, r);
        return rings + texture2D(uNoise, p * 0.32 + uTime * vec2(0.021, 0.014)).g * 0.16
          + texture2D(uNoise, p * 0.55 - uTime * vec2(0.017, 0.027)).g * 0.1;
      }
      void main() {
        vec2 e = vec2(0.03, 0.0);
        float h = wave(vPlan);
        vec3 n = normalize(vec3((h - wave(vPlan + e.xy)) * 9.0, 1.0, (h - wave(vPlan + e.yx)) * 9.0));
        vec3 v = normalize(cameraPosition - vWorld);
        float r = length(vPlan);
        float caustic = pow(texture2D(uNoise, vPlan * 0.3 + n.xz * 0.12 + uTime * 0.012).b, 3.0);
        vec3 water = mix(vec3(0.07, 0.42, 0.47), vec3(0.28, 0.68, 0.66), smoothstep(0.5, 1.75, r));
        water += caustic * vec3(0.35, 0.42, 0.34);
        water *= mix(1.0, 0.36, uNight);
        float fresnel = 0.1 + 0.72 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 sky = mix(uHorizon, uMid, clamp(reflect(-v, n).y, 0.0, 1.0));
        vec3 c = mix(water, sky, fresnel);
        float glint = pow(max(dot(reflect(-v, n), uSunDir), 0.0), 90.0);
        c += uGlow * glint * 1.1;
        // Lamplight on the water after dark.
        c += vec3(1.0, 0.62, 0.28) * uNight * pow(max(n.x * 0.5 + 0.5, 0.0), 4.0) * 0.55;
        c += smoothstep(1.62, 1.8, r) * 0.1 * (0.6 + h * 3.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
    }),
);
export function Water({ radius, y }: { radius: number; y: number }) {
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, y, 0]}
      material={waterMaterial()}
      dispose={null}
    >
      <circleGeometry args={[radius, 48]} />
    </mesh>
  );
}
