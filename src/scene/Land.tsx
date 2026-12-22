import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { airGlsl, airShared } from "./atmosphere";
import { bake, type Part } from "./bake";
import {
  FIELD,
  LEVEL_MARGIN,
  PLAZA_RADIUS,
  RIVER_SPAN,
  RIVER_SWING,
  groundHeight,
  isOpen,
  plantTrees,
  riverDistance,
  riverZ,
  seeded,
  type Planted,
  type World,
} from "./layout";
import { FallingLeaves } from "./Life";
import { mats } from "./materials";

/** Red: bare earth. Green: soft contact shade under houses and trees. */
function groundMask(world: World, trees: Planted[]) {
  const pad = 6,
    back = 28,
    x0 = world.minX - pad,
    z0 = -world.halfZ - back,
    w = world.maxX - world.minX + pad * 2,
    h = world.halfZ * 2 + pad + back,
    scale = Math.min(14, 4096 / Math.max(w, h));
  const el = document.createElement("canvas");
  el.width = Math.ceil(w * scale);
  el.height = Math.ceil(h * scale);
  const c = el.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, el.width, el.height);
  c.globalCompositeOperation = "lighter";
  c.setTransform(scale, 0, 0, scale, -x0 * scale, -z0 * scale);
  const spot = (
    x: number,
    z: number,
    r: number,
    solid: number,
    rgb: string,
  ) => {
    const g = c.createRadialGradient(x, z, 0, x, z, r);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(solid, `rgba(${rgb},1)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, z, r, 0, 7);
    c.fill();
  };
  c.lineCap = "round";
  for (const d of world.districts) {
    spot(d.x, 0, PLAZA_RADIUS + 1.1, 0.8, "255,0,0");
    for (const s of d.sites) {
      spot(d.x + s.x, s.z, 3.5 * s.scale, 0.5, "255,0,0");
      spot(d.x + s.x, s.z, 3.1 * s.scale, 0.45, "0,215,0");
    }
    const path = (line: [number, number][], scale: number) => {
      for (const [width, alpha] of [
        [2.3, 0.2],
        [1.8, 0.3],
        [1.35, 0.55],
      ]) {
        c.strokeStyle = `rgba(255,0,0,${alpha})`;
        c.lineWidth = width * scale;
        c.beginPath();
        line.forEach(([x, z], i) =>
          i ? c.lineTo(d.x + x, z) : c.moveTo(d.x + x, z),
        );
        c.stroke();
      }
    };
    d.lanes.forEach((lane) => path(lane, 1));
    path(d.track, 0.82);
  }
  // Beyond the first bridge the footpath climbs to the windmill.
  const first = world.districts[0],
    bx = first.x + first.bridge,
    bz = riverZ(world.river, bx);
  for (let i = 0; i <= 60; i++) {
    const t = i / 60,
      x = bx + (world.windmill.x + 1.5 - bx) * t * t * (3 - 2 * t),
      z = bz - 3.2 + (world.windmill.z + 3 - bz + 3.2) * t;
    spot(x, z, 1.15, 0.2, "95,0,0");
  }
  spot(world.windmill.x, world.windmill.z, 4.4, 0.5, "255,0,0");
  spot(world.windmill.x, world.windmill.z, 3.8, 0.4, "0,200,0");
  for (const t of trees)
    if (t.y === 0) {
      spot(t.x, t.z, 0.85 * t.scale, 0.2, "165,0,0");
      spot(t.x, t.z, 1.9 * t.scale, 0.05, "0,120,0");
    }
  const map = new THREE.CanvasTexture(el);
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  return { map, rect: new THREE.Vector4(x0, z0, w, h) };
}

const landGlsl = /* glsl */ `
${airGlsl}
uniform vec2 uRiver;
uniform vec4 uField;
float riverLine(float x) {
  float t = clamp((x - uRiver.y) / ${RIVER_SPAN.toFixed(1)}, 0.0, 1.0);
  return uRiver.x + 1.5 * sin(x * 0.085 + 0.6) + 0.7 * sin(x * 0.21)
    + t * t * (3.0 - 2.0 * t) * ${RIVER_SWING.toFixed(1)};
}
float riverDistance(vec2 p) {
  float slope = (riverLine(p.x + 0.25) - riverLine(p.x - 0.25)) * 2.0;
  return abs(p.y - riverLine(p.x)) / sqrt(1.0 + slope * slope);
}
uniform sampler2D uMask;
uniform vec4 uMaskRect;
vec4 groundMask(vec2 p) {
  return texture2D(uMask, (p - uMaskRect.xy) / uMaskRect.zw);
}
vec3 meadow(vec2 p) {
  float broad = texture2D(uNoise, p * 0.0105).r;
  float patchy = texture2D(uNoise, p * 0.043 + 0.37).r;
  vec3 g = mix(vec3(0.165, 0.265, 0.07), vec3(0.30, 0.385, 0.105), smoothstep(0.34, 0.66, broad));
  g = mix(g, vec3(0.46, 0.42, 0.155), smoothstep(0.5, 0.76, patchy) * 0.6);
  return g;
}
float bare(vec2 p, float m) {
  float ragged = texture2D(uNoise, p * 0.19).g * 0.6 + texture2D(uNoise, p * 0.7).r * 0.4;
  return smoothstep(0.42, 0.6, m + (ragged - 0.5) * 0.75);
}
`;

function Terrain({
  world,
  uniforms,
}: {
  world: World;
  uniforms: Record<string, THREE.IUniform>;
}) {
  const geometry = useMemo(() => {
    // Rows follow the river so its banks stay crisp; hills beyond are sparse.
    const grow = (t: number) => t ** 2.4 * 1500;
    const width = world.maxX - world.minX,
      columns = Math.min(230, Math.ceil((width + 70) / 1.7));
    const xs = [
      ...Array.from({ length: 34 }, (_, i) => -35 - grow(1 - i / 34)),
      ...Array.from(
        { length: columns + 1 },
        (_, i) => -35 + (i / columns) * (width + 70),
      ),
      ...Array.from({ length: 34 }, (_, i) => width + 35 + grow((i + 1) / 34)),
    ].map((x) => x + world.minX);
    const level = world.halfZ + LEVEL_MARGIN;
    const position: number[] = [],
      wet: number[] = [],
      index: number[] = [];
    let rows = 0;
    for (const x of xs) {
      const middle = riverZ(world.river, x),
        column = [
          ...Array.from({ length: 40 }, (_, i) =>
            Math.min(middle - 5 - (40 - i) * 0.5, -level - grow(1 - i / 40)),
          ),
          ...Array.from({ length: 23 }, (_, i) => middle - 5 + (i / 22) * 10),
          ...Array.from({ length: 12 }, (_, i) =>
            Math.max(
              middle + 5 + (i + 1) * 0.5,
              -level + ((i + 1) / 12) * level * 2,
            ),
          ),
          ...Array.from({ length: 34 }, (_, i) =>
            Math.max(middle + 11 + (i + 1) * 0.5, level + grow((i + 1) / 34)),
          ),
        ];
      rows = column.length;
      for (const z of column) {
        position.push(x, groundHeight(world, x, z) - 0.03, z);
        wet.push(riverDistance(world.river, x, z));
      }
    }
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j,
          b = a + rows;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("wet", new THREE.Float32BufferAttribute(wet, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }, [world]);
  const material = useMemo(() => {
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float wet;\nvarying float vWet;\nvarying vec3 vLand;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvWet = wet;\nvLand = (modelMatrix * vec4(position, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying float vWet;\nvarying vec3 vLand;\n${landGlsl}`,
        )
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          vec2 lp = vLand.xz;
          vec4 gm = groundMask(lp);
          float nearby = 1.0 - smoothstep(30.0, 130.0, length(vViewPosition));
          float blades = mix(0.5, texture2D(uNoise, lp * vec2(1.5, 0.8)).b * 0.6 + texture2D(uNoise, lp * 0.42).g * 0.4, nearby);
          vec3 turf = meadow(lp) * (0.62 + blades * 0.72);
          float grit = texture2D(uNoise, lp * 0.5).g;
          float pebble = smoothstep(0.66, 0.78, texture2D(uNoise, lp * 0.95).b);
          vec3 earth = mix(vec3(0.33, 0.215, 0.12), vec3(0.50, 0.37, 0.225), grit) * (1.0 + pebble * 0.3);
          // Shingle and damp soil along the water; furrows between the lavender.
          float bank = smoothstep(3.5, 2.6, vWet + (grit - 0.5) * 1.1);
          vec2 inField = abs(lp - uField.xy) - uField.zw;
          float field = smoothstep(0.5, -0.5, max(inField.x, inField.y) + (grit - 0.5) * 1.6);
          float soil = max(max(bare(lp, gm.r) * step(0.02, gm.r), bank), field * 0.8);
          diffuseColor.rgb = mix(turf, earth, soil);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.27, 0.19) * (0.7 + pebble * 0.6), bank * smoothstep(2.9, 2.2, vWet));
          diffuseColor.rgb *= (1.0 - gm.g * 0.5) * cloudShade(lp);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          /* glsl */ `#include <normal_fragment_maps>
          {
            vec2 e = vec2(0.05, 0.0);
            float a = texture2D(uNoise, lp * 0.5).g;
            vec2 slope = vec2(texture2D(uNoise, (lp + e.xy) * 0.5).g - a, texture2D(uNoise, (lp + e.yx) * 0.5).g - a);
            normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 2.6 * nearby);
          }`,
        );
    };
    m.customProgramCacheKey = () => "land";
    return m;
  }, [uniforms]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      geometry={geometry}
      material={material}
      renderOrder={50}
      receiveShadow
      frustumCulled={false}
    />
  );
}

const PATCH = 58;
/** One patch of blades follows the camera; every blade keeps a fixed root. */
function Grass({
  world,
  uniforms,
  density,
}: {
  world: World;
  uniforms: Record<string, THREE.IUniform>;
  density: number;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const center = useMemo(() => ({ value: new THREE.Vector2() }), []);
  const fade = useMemo(() => ({ value: 1 }), []);
  const geometry = useMemo(() => {
    const random = seeded(7),
      position: number[] = [],
      index: number[] = [];
    for (let b = 0; b < 5; b++) {
      const angle = b * 2.4 + random(),
        r = 0.03 + random() * 0.17,
        ox = Math.cos(angle) * r,
        oz = Math.sin(angle) * r,
        face = random() * 6.28,
        wx = Math.cos(face) * 0.032,
        wz = Math.sin(face) * 0.032,
        lean = 0.1 + random() * 0.13,
        tall = 0.62 + random() * 0.4,
        at = position.length / 3;
      const lx = -Math.sin(face) * lean,
        lz = Math.cos(face) * lean;
      position.push(
        ox - wx,
        0,
        oz - wz,
        ox + wx,
        0,
        oz + wz,
        ox - wx * 0.7 + lx * 0.35,
        tall * 0.55,
        oz - wz * 0.7 + lz * 0.35,
        ox + wx * 0.7 + lx * 0.35,
        tall * 0.55,
        oz + wz * 0.7 + lz * 0.35,
        ox + lx,
        tall,
        oz + lz,
      );
      index.push(
        at,
        at + 1,
        at + 2,
        at + 1,
        at + 3,
        at + 2,
        at + 2,
        at + 3,
        at + 4,
      );
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(
        position.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    g.setIndex(index);
    const count = Math.round(34000 * density),
      seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++)
      seeds.set(
        [random() * PATCH, random() * PATCH, random(), random()],
        i * 4,
      );
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    return g;
  }, [density]);
  const material = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, {
        uCenter: center,
        uFade: fade,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\n${landGlsl}\nattribute vec4 seed;\nuniform vec2 uCenter;\nuniform float uFade;\nuniform vec4 uStrip;\nvarying vec3 vBlade;`,
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          vec2 root = (fract((seed.xy - uCenter) / ${PATCH.toFixed(1)}) - 0.5) * ${PATCH.toFixed(1)} + uCenter;
          vec4 gm = groundMask(root);
          float edge = smoothstep(${(PATCH * 0.5).toFixed(1)}, ${(PATCH * 0.33).toFixed(1)}, length(root - uCenter));
          vec2 beyond = max(max(uStrip.xy - root, root - uStrip.zw), 0.0);
          float level = 1.0 - smoothstep(6.0, 11.0, length(beyond));
          float lush = texture2D(uNoise, root * 0.05 + 0.2).r;
          float tall = (0.2 + lush * 0.42 + seed.z * 0.13) * edge * level * uFade;
          tall *= 1.0 - smoothstep(0.12, 0.5, gm.r);
          tall *= smoothstep(2.9, 3.7, riverDistance(root)) * max(grown(root), 0.0);
          float turn = seed.w * 6.2831853;
          mat2 spin = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
          vec3 transformed = vec3(spin * position.xz * (0.7 + tall), position.y * tall).xzy;
          float k = position.y * position.y;
          float wind = gust(root);
          float ripple = sin(uTime * 2.3 + root.x * 0.9 + root.y * 0.6 + seed.w * 3.0) * 0.12;
          transformed.xz += vec2(0.85, 0.5) * (wind * 0.75 + ripple + 0.12) * k * tall;
          transformed.y -= wind * wind * k * tall * 0.18;
          transformed.xz += root;
          transformed.y -= 0.05 + step(tall, 0.035) * 5.0;
          vec3 turf = meadow(root) * mix(0.6, 1.42, position.y);
          turf = mix(turf, turf * vec3(1.35, 1.2, 0.8) + 0.02, max(wind, 0.0) * position.y * 0.8);
          vBlade = turf * (0.86 + seed.z * 0.28) * (1.0 - gm.g * 0.45) * cloudShade(root);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBlade;")
        .replace("#include <color_fragment>", "diffuseColor.rgb = vBlade;")
        // Light blades like the meadow they stand in, from either side.
        .replace(
          "#include <normal_fragment_begin>",
          "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;",
        );
    };
    m.customProgramCacheKey = () => "grass";
    return m;
  }, [uniforms, center, fade]);
  const controls = useThree((s) => s.controls) as {
    target?: THREE.Vector3;
  } | null;
  useFrame(({ camera }) => {
    const target = controls?.target;
    if (!target || !mesh.current) return;
    // Favour the ground between the camera and what it looks at.
    center.value.set(
      THREE.MathUtils.lerp(target.x, camera.position.x, 0.12),
      THREE.MathUtils.lerp(target.z, camera.position.z, 0.12),
    );
    const distance = camera.position.distanceTo(target);
    fade.value = 1 - THREE.MathUtils.smoothstep(distance, 48, 85);
    mesh.current.visible = fade.value > 0.01;
  });
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      receiveShadow
      frustumCulled={false}
    />
  );
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  scale: number | [number, number, number];
  turn: number;
  color: THREE.ColorRepresentation;
}
export function Scattered({
  geometry,
  material,
  items,
  shadow = false,
  shaded = true,
}: {
  /** Crowns skip received shadows, which keeps their leaves soft. */
  shaded?: boolean;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Placement[];
  shadow?: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new THREE.Object3D(),
      c = new THREE.Color();
    items.forEach((item, i) => {
      o.position.set(item.x, item.y, item.z);
      o.rotation.set(0, item.turn, 0);
      if (typeof item.scale === "number") o.scale.setScalar(item.scale);
      else o.scale.set(...item.scale);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(item.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={mesh}
      args={[geometry, material, items.length]}
      castShadow={shadow}
      receiveShadow={shaded}
      dispose={null}
    />
  );
}

/** Leaf sprays wrapped around soft clumps, lit as one rounded crown. */
function crownGeometry(cards: number, size: number) {
  const random = seeded(19),
    clumps = [
      [0, 2.75, 0, 0.95],
      [0.72, 2.25, 0.2, 0.78],
      [-0.68, 2.3, 0.32, 0.76],
      [0.12, 2.2, -0.74, 0.76],
      [-0.2, 2.05, 0.74, 0.7],
      [0.5, 1.8, -0.5, 0.58],
      [-0.55, 1.78, -0.42, 0.6],
    ];
  const position: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    middle = new THREE.Vector3(0, 2.05, 0),
    q = new THREE.Quaternion(),
    forward = new THREE.Vector3(0, 0, 1);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (let i = 0; i < cards; i++) {
    const [cx, cy, cz, r] = clumps[i % clumps.length],
      y = 1 - 2 * random(),
      a = random() * 6.28,
      s = Math.sqrt(1 - y * y),
      out = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s),
      at = out
        .clone()
        .multiplyScalar(r * (0.76 + random() * 0.24))
        .add(new THREE.Vector3(cx, cy, cz)),
      face = out
        .clone()
        .add(
          new THREE.Vector3(
            random() - 0.5,
            random() - 0.5,
            random() - 0.5,
          ).multiplyScalar(1.1),
        )
        .normalize(),
      n = at
        .clone()
        .sub(middle)
        .normalize()
        .multiplyScalar(0.55)
        .addScaledVector(out, 0.6)
        .normalize(),
      spin = random() * 6.28,
      half = size * (0.8 + random() * 0.45),
      // Hollows between the clumps and the underside stay darker.
      depth = THREE.MathUtils.clamp(
        0.66 + (at.y - 1.3) * 0.2 + at.distanceTo(middle) * 0.1,
        0.62,
        1.12,
      );
    q.setFromUnitVectors(forward, face);
    for (const [u, v] of corners) {
      const p = new THREE.Vector3(
        (u * Math.cos(spin) - v * Math.sin(spin)) * half,
        (u * Math.sin(spin) + v * Math.cos(spin)) * half,
        0,
      )
        .applyQuaternion(q)
        .add(at);
      position.push(...p.toArray());
      normal.push(...n.toArray());
      uv.push((u + 1) / 2, (v + 1) / 2);
      color.push(depth, depth, depth * 0.96);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  return g;
}
function trunkGeometry() {
  const limb = (
    at: [number, number, number],
    turn: [number, number, number],
    r: number,
    h: number,
  ): Part => ({
    geo: new THREE.CylinderGeometry(r * 0.62, r, h, 7),
    at,
    turn,
    color: "#7a5a43",
  });
  return bake(
    [
      {
        geo: new THREE.CylinderGeometry(0.12, 0.2, 1.7, 8),
        at: [0, 0.8, 0],
        color: "#7a5a43",
      },
      {
        geo: new THREE.CylinderGeometry(0.18, 0.34, 0.24, 8),
        at: [0, 0.08, 0],
        color: "#6d503c",
      },
      limb([0.3, 1.75, 0.05], [0, 0, -0.65], 0.09, 0.95),
      limb([-0.28, 1.8, 0.1], [0.15, 0, 0.6], 0.09, 0.95),
      limb([0.03, 1.85, -0.27], [-0.6, 0, 0], 0.08, 0.9),
    ],
    { density: 1.1, shade: (p) => 0.62 + Math.min(p.y, 1.2) * 0.3 },
  );
}
function pineGeometry() {
  const parts: Part[] = [
    {
      geo: new THREE.CylinderGeometry(0.08, 0.15, 0.9, 6),
      at: [0, 0.4, 0],
      color: "#6b4f3b",
    },
  ];
  const random = seeded(5);
  for (let i = 0; i < 5; i++) {
    const r = 1.05 - i * 0.19,
      cone = new THREE.ConeGeometry(r, 1.05, 11, 1, true),
      p = cone.getAttribute("position");
    for (let v = 0; v < p.count; v++)
      if (p.getY(v) < 0) {
        const k = 0.84 + random() * 0.3;
        p.setXYZ(v, p.getX(v) * k, p.getY(v) - random() * 0.12, p.getZ(v) * k);
      }
    cone.computeVertexNormals();
    parts.push({
      geo: cone,
      at: [0, 1.15 + i * 0.58, 0],
      turn: [0, i * 0.7, 0],
      color: "#ffffff",
    });
  }
  return bake(parts, {
    shade: (p) => 0.6 + Math.min(Math.hypot(p.x, p.z), 1) * 0.3 + p.y * 0.05,
  });
}
const greens = [
  "#8fb052",
  "#a3bb5c",
  "#7ea456",
  "#b4c065",
  "#96b060",
  "#cdb657",
];
const firs = ["#5d8a5e", "#6b9463", "#548060", "#789c66"];
const petals = [
  "#fff6e6",
  "#ffd45e",
  "#f08a9b",
  "#b79af0",
  "#7fb2f2",
  "#ff9d6b",
];

function Planting({
  world,
  trees,
}: {
  world: World;
  trees: ReturnType<typeof plantTrees>;
}) {
  const shapes = useMemo(() => {
    const stem = new THREE.PlaneGeometry(0.02, 0.36).translate(0, 0.18, 0);
    const flower: Part[] = [{ geo: stem, color: "#5c8440" }];
    for (let i = 0; i < 5; i++)
      flower.push({
        geo: new THREE.CircleGeometry(0.052, 6)
          .scale(1, 0.68, 1)
          .translate(0.05, 0, 0)
          .rotateX(-1.15),
        turn: [0, i * 1.2566, 0],
        at: [0, 0.37, 0],
        color: "#ffffff",
      });
    flower.push({
      geo: new THREE.SphereGeometry(0.03, 6, 5),
      at: [0, 0.385, 0],
      color: "#ffd873",
    });
    const rock = new THREE.IcosahedronGeometry(0.5, 2),
      p = rock.getAttribute("position"),
      v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(
        1 + 0.13 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 8 + 1),
      );
      p.setXYZ(i, v.x, v.y, v.z);
    }
    rock.computeVertexNormals();
    return {
      crown: crownGeometry(290, 0.42),
      // Woodland is far away, so it needs fewer, larger sprays.
      woodland: crownGeometry(84, 0.68),
      trunk: trunkGeometry(),
      pine: pineGeometry(),
      flower: bake(flower),
      rock: bake([{ geo: rock, color: "#ffffff" }], {
        density: 0.8,
        shade: (q) => 0.95 + q.y * 0.4,
      }),
    };
  }, []);
  useEffect(
    () => () => Object.values(shapes).forEach((g) => g.dispose()),
    [shapes],
  );
  const { near, far, trunks, pines, flowers, rocks } = useMemo(() => {
    const crown = (t: Planted, i: number): Placement & { scale: number } => ({
      ...t,
      // An occasional blossom tree among the greens.
      color:
        t.y === 0 && i % 13 === 4
          ? "#f2a9bd"
          : greens[Math.floor(t.tint * greens.length)],
    });
    const all = trees.round.map(crown);
    const random = seeded(88),
      flowers: Placement[] = [],
      rocks: Placement[] = [];
    for (const d of world.districts) {
      const span = d.radius + 9;
      for (let i = 0; i < 46; i++) {
        const a = random() * 6.28,
          r = 6 + Math.sqrt(random()) * span,
          cx = d.x + Math.cos(a) * r,
          cz = Math.sin(a) * r,
          color = petals[Math.floor(random() * petals.length)];
        for (let k = 0; k < 13; k++) {
          const x = cx + (random() + random() - 1) * 1.9,
            z = cz + (random() + random() - 1) * 1.9;
          if (!isOpen(world, x, z, 0.1)) continue;
          flowers.push({
            x,
            y: groundHeight(world, x, z) - 0.02,
            z,
            scale: 0.6 + random() * 0.55,
            turn: random() * 6.28,
            color,
          });
        }
      }
      for (let i = 0; i < 60; i++) {
        const x = d.x + (random() - 0.5) * span * 2.6,
          z = (random() - 0.5) * span * 2.6,
          s = 0.22 + random() ** 4 * 1.25;
        if (!isOpen(world, x, z, s)) continue;
        rocks.push({
          x,
          y: groundHeight(world, x, z) + s * 0.08,
          z,
          scale: [s * 1.25, s * (0.6 + random() * 0.3), s],
          turn: random() * 6.28,
          color: ["#a8a497", "#b9b1a0", "#949a92"][i % 3],
        });
      }
    }
    return {
      near: all.filter((t) => t.y === 0),
      far: all.filter((t) => t.y !== 0),
      trunks: trees.round.map((t): Placement => ({ ...t, color: "#ffffff" })),
      pines: trees.pines.map((t): Placement => ({
        ...t,
        color: firs[Math.floor(t.tint * firs.length)],
      })),
      flowers,
      rocks,
    };
  }, [world, trees]);
  return (
    <>
      <Scattered
        geometry={shapes.crown}
        material={mats.leaf()}
        items={near}
        shadow
        shaded={false}
      />
      <FallingLeaves trees={near} />
      <Scattered
        geometry={shapes.woodland}
        material={mats.leaf()}
        items={far}
        shaded={false}
      />
      <Scattered
        geometry={shapes.trunk}
        material={mats.bark()}
        items={trunks}
        shadow
      />
      <Scattered
        geometry={shapes.pine}
        material={mats.needles()}
        items={pines}
        shaded={false}
      />
      <Scattered
        geometry={shapes.flower}
        material={mats.flower()}
        items={flowers}
      />
      <Scattered
        geometry={shapes.rock}
        material={mats.slab()}
        items={rocks}
        shadow
      />
    </>
  );
}

/** Individually set stones for the square and the lanes. */
function Paving({ world }: { world: World }) {
  const geometry = useMemo(
    () =>
      bake(
        [
          {
            geo: new RoundedBoxGeometry(1, 0.16, 1, 2, 0.06),
            color: "#ffffff",
          },
        ],
        { density: 0.6 },
      ),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const stones = useMemo(() => {
    const random = seeded(3),
      out: Placement[] = [];
    const warm = ["#cdb995", "#bfa984", "#d8c7a6", "#b7a589", "#c9b08c"],
      grey = ["#b9ad97", "#a99f8c", "#c5baa3"];
    for (const d of world.districts) {
      for (let ring = 0; ring < 6; ring++) {
        const r = 2.45 + ring * 0.47,
          accent = ring === 0 || ring === 5,
          count = Math.round((r * 6.283) / (accent ? 0.42 : 0.6));
        for (let i = 0; i < count; i++) {
          const a = ((i + (ring % 2) * 0.5) / count) * 6.283,
            width = (r * 6.283) / count - 0.045;
          out.push({
            x: d.x + Math.cos(a) * r,
            y: -0.035 + random() * 0.022,
            z: Math.sin(a) * r,
            scale: [0.42, 1, width],
            turn: -a + (random() - 0.5) * 0.05,
            color: (accent ? grey : warm)[
              Math.floor(random() * (accent ? 3 : 5))
            ],
          });
        }
      }
      for (const lane of d.lanes)
        lane.forEach(([x, z], i) => {
          if (i === 0) return;
          const [px, pz] = lane[i - 1],
            heading = Math.atan2(x - px, z - pz),
            split = (i % 2 ? 0.42 : 0.58) + (random() - 0.5) * 0.08,
            width = 1.18;
          for (const [from, to] of [
            [0, split],
            [split, 1],
          ]) {
            const across = ((from + to) / 2 - 0.5) * width;
            out.push({
              x: d.x + x + Math.cos(heading) * across,
              y: -0.04 + random() * 0.025,
              z: z - Math.sin(heading) * across,
              scale: [(to - from) * width - 0.06, 1, 0.44],
              turn: heading + (random() - 0.5) * 0.09,
              color: warm[Math.floor(random() * 5)],
            });
          }
        });
      // Worn stepping stones lead down to the bridge.
      d.track.forEach(([x, z], i) => {
        if (i < 1 || i > d.track.length - 2) return;
        const side = (i % 2 ? 1 : -1) * 0.17 + (random() - 0.5) * 0.1;
        out.push({
          x: d.x + x + side,
          y: -0.05 + random() * 0.02,
          z,
          scale: [0.5 + random() * 0.14, 1, 0.36 + random() * 0.1],
          turn: random() * 0.7 - 0.35,
          color: grey[i % 3],
        });
      });
    }
    return out;
  }, [world]);
  return (
    <Scattered geometry={geometry} material={mats.slab()} items={stones} />
  );
}

export function Land({ world, density }: { world: World; density: number }) {
  const trees = useMemo(() => plantTrees(world), [world]);
  const uniforms = useMemo(() => {
    const mask = groundMask(world, trees.round);
    return {
      ...airShared,
      uRiver: { value: new THREE.Vector2(world.river.z, world.river.bend) },
      uField: {
        value: new THREE.Vector4(world.field.x, world.field.z, ...FIELD),
      },
      uMask: { value: mask.map },
      uMaskRect: { value: mask.rect },
      uStrip: {
        value: new THREE.Vector4(
          world.minX,
          -world.halfZ,
          world.maxX,
          world.halfZ,
        ),
      },
    };
  }, [world, trees]);
  useEffect(() => () => uniforms.uMask.value.dispose(), [uniforms]);
  return (
    <group>
      <Terrain world={world} uniforms={uniforms} />
      {density > 0 && (
        <Grass world={world} uniforms={uniforms} density={density} />
      )}
      <Paving world={world} />
      <Planting world={world} trees={trees} />
    </group>
  );
}
