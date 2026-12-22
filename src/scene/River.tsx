import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { air } from "./atmosphere";
import { bake, box, type Part } from "./bake";
import { Scattered, type Placement } from "./Land";
import {
  WATER_LEVEL,
  groundHeight,
  riverSlope,
  riverZ,
  seeded,
  type World,
} from "./layout";
import { mats } from "./materials";

let water: THREE.ShaderMaterial | undefined;
/** Moving current, sky reflection, sun sparkle and foam along the shore. */
const waterMaterial = () =>
  (water ??= new THREE.ShaderMaterial({
    uniforms: air,
    toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec2 flow;
      varying vec2 vFlow;
      varying vec3 vWorld;
      void main() {
        vFlow = flow;
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uNight;
      uniform vec2 uFog;
      uniform vec3 uSunDir, uMid, uHorizon, uGlow;
      varying vec2 vFlow;
      varying vec3 vWorld;
      float wave(vec2 p) {
        // Quicker in the middle than along the banks.
        float speed = uTime * 0.05;
        return texture2D(uNoise, p * vec2(0.07, 0.2) - vec2(speed, 0.0)).g
          + texture2D(uNoise, p * vec2(0.17, 0.31) - vec2(speed * 1.9, speed * 0.3)).b * 0.6;
      }
      void main() {
        vec2 e = vec2(0.09, 0.0);
        float h = wave(vFlow);
        vec3 n = normalize(vec3((h - wave(vFlow + e.xy)) * 2.4, 1.0, (h - wave(vFlow + e.yx)) * 2.4));
        vec3 toEye = cameraPosition - vWorld;
        float far = length(toEye);
        vec3 v = toEye / far;
        float side = abs(vFlow.y);
        vec3 c = mix(vec3(0.36, 0.66, 0.58), vec3(0.07, 0.38, 0.47), smoothstep(2.5, 0.7, side));
        c += (h - 0.8) * vec3(0.12, 0.2, 0.2);
        c *= mix(1.0, 0.34, uNight);
        float fresnel = 0.1 + 0.7 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 bounce = reflect(-v, n);
        c = mix(c, mix(uHorizon, uMid, clamp(bounce.y, 0.0, 1.0)), fresnel);
        float glint = pow(max(dot(bounce, uSunDir), 0.0), 60.0);
        c += uGlow * glint * 1.2;
        // Foam gathers where the current drags on the shore.
        float broken = texture2D(uNoise, vFlow * vec2(0.22, 0.6) - vec2(uTime * 0.04, 0.0)).b;
        float shore = smoothstep(1.95, 2.42, side + (broken - 0.5) * 0.9);
        float streak = smoothstep(0.76, 0.84, texture2D(uNoise, vFlow * vec2(0.05, 0.5) - vec2(uTime * 0.045, 0.0)).b) * 0.35;
        c = mix(c, mix(vec3(0.93, 0.98, 0.97), uHorizon, 0.35) * mix(1.0, 0.45, uNight), clamp(shore * 0.55 + streak, 0.0, 0.8));
        c = mix(c, uHorizon, clamp((far - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));

function ribbon(world: World) {
  const position: number[] = [],
    flow: number[] = [],
    index: number[] = [];
  let along = 0,
    px = 0,
    pz = 0;
  const from = world.minX - 170,
    to = world.maxX + 190,
    count = Math.ceil((to - from) / 1.4);
  for (let i = 0; i <= count; i++) {
    const x = from + ((to - from) * i) / count,
      z = riverZ(world.river, x),
      s = riverSlope(world.river, x),
      l = Math.hypot(1, s);
    if (i) along += Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
    for (const side of [-3.1, 0, 3.1]) {
      position.push(x - (s / l) * side, WATER_LEVEL, z + side / l);
      flow.push(along, side);
    }
    if (i < count) {
      const a = i * 3;
      for (const k of [0, 1])
        index.push(
          a + k,
          a + k + 1,
          a + k + 3,
          a + k + 3,
          a + k + 1,
          a + k + 4,
        );
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("flow", new THREE.Float32BufferAttribute(flow, 2));
  g.setIndex(index);
  return g;
}

/** Height of the bridge deck, measured from the middle of the river. */
export const deckHeight = (t: number) =>
  Math.abs(t) < 4.3 ? 0.04 + 1.08 * Math.cos((t * Math.PI) / 8.6) ** 2 : 0;

function bridgeGeometry() {
  const WIDTH = 2,
    curve = (lift: number) =>
      Array.from({ length: 25 }, (_, i) => {
        const x = -4.25 + (i / 24) * 8.5;
        return [x, deckHeight(x) + lift] as const;
      });
  const upright = (g: THREE.BufferGeometry, x: number) =>
    g.rotateY(Math.PI / 2).translate(x, 0, 0);
  const body = new THREE.Shape();
  body.moveTo(-4.25, -0.7);
  for (const [x, y] of curve(-0.04)) body.lineTo(x, y);
  body.lineTo(4.25, -0.7);
  body.lineTo(2.35, -0.7);
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI;
    body.lineTo(Math.cos(a) * 2.35, -0.6 + Math.sin(a) * 1.28);
  }
  body.closePath();
  const wall = new THREE.Shape();
  curve(-0.1).forEach(([x, y], i) =>
    i ? wall.lineTo(x, y) : wall.moveTo(x, y),
  );
  for (const [x, y] of curve(0.4).reverse()) wall.lineTo(x, y);
  wall.closePath();
  const extrude = (shape: THREE.Shape, depth: number) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  const parts: Part[] = [
    { geo: upright(extrude(body, WIDTH), -WIDTH / 2), color: "#b9ab93" },
    { geo: upright(extrude(wall, 0.2), -WIDTH / 2 - 0.04), color: "#b3a58c" },
    { geo: upright(extrude(wall, 0.2), WIDTH / 2 - 0.16), color: "#b3a58c" },
  ];
  const random = seeded(17),
    tones = ["#cdbfa5", "#bfb097", "#d6c9ae", "#b5a78e"],
    tone = () => tones[Math.floor(random() * tones.length)];
  for (const side of [-1, 1]) {
    const x = side * (WIDTH / 2 - 0.06);
    for (let i = 0; i < 17; i++) {
      const z = -4.05 + i * 0.506,
        tilt = Math.atan2(deckHeight(z + 0.05) - deckHeight(z - 0.05), 0.1);
      parts.push(
        box([x, deckHeight(z) + 0.44, z], [0.34, 0.11, 0.48], tone(), [
          -tilt,
          0,
          0,
        ]),
      );
    }
    // Ring stones around the arch.
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI,
        z = Math.cos(a) * 2.45,
        y = -0.6 + Math.sin(a) * 1.38,
        // Each stone points straight out from the curve.
        out = Math.atan2(Math.sin(a) * 2.45, Math.cos(a) * 1.38);
      parts.push(
        box([side * (WIDTH / 2 + 0.01), y, z], [0.1, 0.26, 0.4], tone(), [
          Math.PI / 2 - out,
          0,
          0,
        ]),
      );
    }
    for (const end of [-4.3, 4.3])
      parts.push(
        box([x, 0.42, end], [0.46, 0.95, 0.46], "#c4b69c"),
        box([x, 0.93, end], [0.56, 0.12, 0.56], "#d6c9ae"),
      );
  }
  for (let i = 0; i < 20; i++) {
    const z = -4.18 + i * 0.44,
      tilt = Math.atan2(deckHeight(z + 0.05) - deckHeight(z - 0.05), 0.1);
    for (const [x, w] of i % 2
      ? [
          [-0.52, 0.54],
          [0.05, 0.56],
          [0.58, 0.44],
        ]
      : [
          [-0.58, 0.42],
          [-0.05, 0.6],
          [0.54, 0.52],
        ])
      parts.push(
        box([x, deckHeight(z) - 0.01, z], [w, 0.1, 0.4], tone(), [-tilt, 0, 0]),
      );
  }
  return bake(parts, {
    density: 0.62,
    shade: (p) => 0.66 + 0.36 * THREE.MathUtils.smoothstep(p.y, -0.5, 0.7),
  });
}

let haze: THREE.ShaderMaterial | undefined;
/** Mist lies on the water at first light and thins out as the day warms. */
const mistMaterial = () =>
  (haze ??= new THREE.ShaderMaterial({
    uniforms: air,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uNight;
      attribute vec4 bank;
      varying vec2 vAt;
      varying float vAmount;
      void main() {
        float t = uTime * 0.05 + bank.w * 6.28;
        vec4 mv = viewMatrix * vec4(bank.x + sin(t) * 5.0, 0.55 + bank.w * 0.7, bank.y + cos(t * 0.7) * 1.2, 1.0);
        mv.xy += position.xy * vec2(bank.z, bank.z * 0.2);
        gl_Position = projectionMatrix * mv;
        vAt = position.xy;
        vAmount = smoothstep(0.05, 0.16, uNight) * (1.0 - smoothstep(0.24, 0.5, uNight)) * 0.5
          + smoothstep(0.75, 1.0, uNight) * 0.13;
        vAmount *= 0.7 + 0.3 * sin(t * 2.3);
        if (vAmount < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCloudLit, uHorizon;
      varying vec2 vAt;
      varying float vAmount;
      void main() {
        float d = length(vAt) * 2.0;
        gl_FragColor = vec4(mix(uHorizon, uCloudLit, 0.5), smoothstep(1.0, 0.0, d) * vAmount);
      }`,
  }));
function Mist({ world }: { world: World }) {
  const geometry = useMemo(() => {
    const random = seeded(9),
      g = new THREE.InstancedBufferGeometry(),
      plane = new THREE.PlaneGeometry(),
      bank: number[] = [];
    g.setIndex(plane.index);
    g.setAttribute("position", plane.getAttribute("position"));
    for (let x = world.minX - 40; x < world.maxX + 50; x += 5.5)
      bank.push(
        x,
        riverZ(world.river, x) + (random() - 0.5) * 4,
        13 + random() * 9,
        random(),
      );
    g.setAttribute(
      "bank",
      new THREE.InstancedBufferAttribute(new Float32Array(bank), 4),
    );
    g.instanceCount = bank.length / 4;
    return g;
  }, [world]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      material={mistMaterial()}
      frustumCulled={false}
      dispose={null}
      raycast={() => null}
    />
  );
}

/** Lantern housings on the four end posts. */
const LANTERNS = [-1, 1].flatMap((x) =>
  [-1, 1].map((z): [number, number, number] => [x * 0.94, 1.16, z * 4.3]),
);
const flame = new THREE.CylinderGeometry(0.11, 0.09, 0.24, 8);
const capShape = new THREE.ConeGeometry(0.2, 0.16, 8);

export function River({ world }: { world: World }) {
  const surface = useMemo(() => ribbon(world), [world]);
  useEffect(() => () => surface.dispose(), [surface]);
  const shapes = useMemo(() => {
    const random = seeded(23),
      reed: Part[] = [];
    for (let i = 0; i < 9; i++) {
      const a = random() * 6.28,
        r = random() * 0.22,
        h = 0.7 + random() * 0.65,
        at: [number, number, number] = [Math.cos(a) * r, 0, Math.sin(a) * r],
        turn: [number, number, number] = [
          random() * 0.24 - 0.12,
          random() * 3.1,
          random() * 0.24 - 0.12,
        ];
      reed.push({
        geo: new THREE.PlaneGeometry(0.045, h, 1, 3).translate(0, h / 2, 0),
        at,
        turn,
        color: ["#7d9a4b", "#92a855", "#6a8a44"][i % 3],
      });
      if (i % 3 === 0)
        reed.push({
          geo: new THREE.CapsuleGeometry(0.035, 0.16, 3, 6).translate(0, h, 0),
          at,
          turn,
          color: "#6f4a2f",
        });
    }
    const pad = new THREE.CircleGeometry(0.3, 14, 0.25, 5.8).rotateX(
      -Math.PI / 2,
    );
    const lily: Part[] = [
      { geo: pad, color: "#5f9450" },
      {
        geo: pad,
        at: [0.42, 0.005, 0.2],
        turn: [0, 2, 0],
        scale: 0.7,
        color: "#6fa35a",
      },
      {
        geo: pad,
        at: [-0.1, 0.003, 0.46],
        turn: [0, 4, 0],
        scale: 0.55,
        color: "#548a4c",
      },
    ];
    for (let i = 0; i < 7; i++)
      lily.push({
        geo: new THREE.ConeGeometry(0.05, 0.16, 4)
          .translate(0, 0.08, 0)
          .rotateX(0.75),
        at: [0.05, 0.02, 0],
        turn: [0, i * 0.9, 0],
        color: i % 2 ? "#ffd9e6" : "#fff3f6",
      });
    return { reed: bake(reed), lily: bake(lily), bridge: bridgeGeometry() };
  }, []);
  useEffect(
    () => () => Object.values(shapes).forEach((g) => g.dispose()),
    [shapes],
  );
  const { reeds, lilies } = useMemo(() => {
    const random = seeded(52),
      reeds: Placement[] = [],
      lilies: Placement[] = [];
    const crossings = world.districts.map((d) => d.x + d.bridge);
    for (let x = world.minX - 26; x < world.maxX + 34; x += 1.1) {
      if (crossings.some((c) => Math.abs(c - x) < 2.6)) continue;
      // Reeds come in stands, with open bank between them.
      if (Math.sin(x * 0.55) + Math.sin(x * 0.23 + 2) < 0.15) continue;
      const side = random() < 0.5 ? -1 : 1,
        s = riverSlope(world.river, x),
        l = Math.hypot(1, s),
        put = (off: number) => ({
          x: x - (s / l) * off,
          z: riverZ(world.river, x) + off / l,
        });
      for (let k = 0; k < 2; k++) {
        const at = put(side * (2.45 + random() * 0.55));
        reeds.push({
          ...at,
          y: groundHeight(world, at.x, at.z) - 0.05,
          scale: 0.8 + random() * 0.5,
          turn: random() * 6.28,
          color: "#ffffff",
        });
      }
      if (random() < 0.4)
        lilies.push({
          ...put(-side * (1.35 + random() * 0.5)),
          y: WATER_LEVEL + 0.02,
          scale: 0.8 + random() * 0.6,
          turn: random() * 6.28,
          color: "#ffffff",
        });
    }
    return { reeds, lilies };
  }, [world]);
  return (
    <>
      <mesh
        geometry={surface}
        material={waterMaterial()}
        renderOrder={55}
        frustumCulled={false}
        dispose={null}
      />
      <Mist world={world} />
      <Scattered
        geometry={shapes.reed}
        material={mats.flower()}
        items={reeds}
        shaded={false}
      />
      <Scattered
        geometry={shapes.lily}
        material={mats.paint()}
        items={lilies}
      />
      {world.districts.map((d) => {
        const x = d.x + d.bridge;
        return (
          <group
            key={d.x}
            position={[x, 0, riverZ(world.river, x)]}
            rotation={[0, -Math.atan(riverSlope(world.river, x)), 0]}
            dispose={null}
          >
            <mesh
              geometry={shapes.bridge}
              material={mats.stone()}
              castShadow
              receiveShadow
            />
            {LANTERNS.map((at, i) => (
              <group key={i} position={at}>
                <mesh geometry={flame} material={mats.bulb()} />
                <mesh
                  geometry={capShape}
                  position={[0, 0.2, 0]}
                  material={mats.dark()}
                />
                <sprite
                  scale={1.7}
                  material={mats.halo()}
                  raycast={() => null}
                />
              </group>
            ))}
          </group>
        );
      })}
    </>
  );
}
