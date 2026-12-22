import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { air } from "./atmosphere";

/** Short-lived specks: footstep dust, hammer sparks, petals and splashes. */
export type PuffKind = "dust" | "spark" | "petal" | "splash" | "heart";
const KINDS: Record<PuffKind, number> = {
  dust: 0,
  spark: 1,
  petal: 2,
  splash: 3,
  heart: 4,
};
const COUNT = 320;
const home = new Float32Array(COUNT * 3),
  push = new Float32Array(COUNT * 3),
  // birth, lifetime, kind, random
  life = new Float32Array(COUNT * 4).fill(-100);
let next = 0;
let live: THREE.BufferGeometry | undefined;

/** Throw a few specks into the air. Anything in the scene can call this. */
export function puff(
  kind: PuffKind,
  at: { x: number; y: number; z: number },
  count: number,
  strength = 1,
) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283,
      out = Math.random();
    home.set([at.x, at.y, at.z], next * 3);
    const [wide, up, lasts] = {
      dust: [0.35, 0.35, 0.8],
      spark: [1.5, 1.5, 0.42],
      petal: [1.7, 4.2, 2.6],
      splash: [0.8, 2.2, 0.6],
      heart: [0.5, 1.15, 1.5],
    }[kind];
    push.set(
      [
        Math.cos(a) * out * wide * strength,
        (0.45 + Math.random() * 0.55) * up * strength,
        Math.sin(a) * out * wide * strength,
      ],
      next * 3,
    );
    life.set(
      [
        air.uTime.value,
        lasts * (0.7 + Math.random() * 0.5),
        KINDS[kind],
        Math.random(),
      ],
      next * 4,
    );
    next = (next + 1) % COUNT;
  }
  if (live)
    for (const name of ["position", "push", "life"])
      live.getAttribute(name).needsUpdate = true;
}

export function Puffs() {
  const { geometry, material } = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(home, 3));
    geometry.setAttribute("push", new THREE.BufferAttribute(push, 3));
    geometry.setAttribute("life", new THREE.BufferAttribute(life, 4));
    const material = new THREE.ShaderMaterial({
      uniforms: air,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uPointScale;
        attribute vec3 push;
        attribute vec4 life;
        varying vec4 vLook; // age, kind, random, spin
        void main() {
          float age = uTime - life.x, t = age / life.y, kind = life.z;
          float drag = kind < 0.5 ? 2.6 : kind > 1.5 && kind < 2.5 ? 1.5 : 0.6;
          float fall = kind < 0.5 ? 0.0 : kind < 1.5 ? 4.5 : kind < 2.5 ? 1.05 : kind < 3.5 ? 7.0 : -0.15;
          vec3 p = position + push * (1.0 - exp(-drag * age)) / drag;
          p.y -= fall * age * age * 0.5;
          if (kind > 1.5 && kind < 2.5) {
            p.x += sin(age * 3.1 + life.w * 20.0) * 0.22 * t;
            p.z += cos(age * 2.7 + life.w * 31.0) * 0.22 * t;
            p.y = max(p.y, 0.06);
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = kind < 0.5 ? 0.16 + t * 0.5 : kind < 1.5 ? 0.09 : kind < 2.5 ? 0.17 : kind < 3.5 ? 0.1 : 0.3 * min(1.0, t * 7.0);
          gl_PointSize = size * uPointScale / -mv.z;
          if (t > 1.0 || t < 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vLook = vec4(t, kind, life.w, age * (3.0 + life.w * 4.0) + life.w * 6.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight;
        varying vec4 vLook;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float t = vLook.x, kind = vLook.y, shade = mix(1.0, 0.45, uNight);
          float d = length(q) * 2.0;
          if (kind < 0.5)
            gl_FragColor = vec4(vec3(0.86, 0.77, 0.62) * shade, smoothstep(1.0, 0.0, d) * (1.0 - t) * 0.5);
          else if (kind < 1.5)
            gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.7), vec3(1.0, 0.55, 0.2), t), smoothstep(1.0, 0.2, d) * (1.0 - t));
          else if (kind < 2.5) {
            float s = sin(vLook.w), c = cos(vLook.w);
            q = mat2(c, s, -s, c) * q;
            // Petals turn edge-on as they tumble.
            q.y /= 0.35 + 0.65 * abs(sin(vLook.w * 0.7));
            float leaf = length(q * vec2(1.0, 1.75)) * 2.0;
            vec3 tint = vLook.z < 0.34 ? vec3(0.98, 0.66, 0.74) : vLook.z < 0.67 ? vec3(1.0, 0.82, 0.42) : vec3(1.0, 0.95, 0.9);
            gl_FragColor = vec4(tint * shade, smoothstep(1.0, 0.8, leaf) * smoothstep(1.0, 0.75, t));
          } else if (kind > 3.5) {
            vec2 h = vec2(abs(q.x), -q.y) * 2.4;
            h.y -= sqrt(h.x) * 0.42 - 0.12;
            gl_FragColor = vec4(mix(vec3(0.95, 0.35, 0.42), vec3(1.0, 0.62, 0.66), vLook.z),
              smoothstep(0.92, 0.82, length(h) * 1.25) * smoothstep(1.0, 0.6, t));
          } else
            gl_FragColor = vec4(vec3(0.88, 0.97, 1.0) * shade, smoothstep(1.0, 0.3, d) * (1.0 - t) * 0.9);
        }`,
    });
    return { geometry, material };
  }, []);
  useEffect(() => {
    live = geometry;
    return () => {
      live = undefined;
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);
  return (
    <points
      geometry={geometry}
      material={material}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
