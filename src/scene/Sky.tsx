import { useMemo } from "react";
import * as THREE from "three";
import { air } from "./atmosphere";

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const fragmentShader = /* glsl */ `
// Full detail everywhere avoids a seam where the panorama wraps.
#undef texture2D
#define texture2D(map, at) textureLod(map, at, 0.0)
varying vec3 vDir;
uniform sampler2D uNoise;
uniform float uTime, uNight;
uniform vec3 uSunDir, uZenith, uMid, uHorizon, uGlow, uCloudLit, uCloudShade, uRidge;

float cumulus(vec2 p, float el) {
  float broad = texture2D(uNoise, p * 0.5 + vec2(uTime * 0.0004, 0.13)).r;
  float puffs = texture2D(uNoise, p + vec2(uTime * 0.0009, 0.0)).b;
  float fine = texture2D(uNoise, p * 3.0 + vec2(uTime * 0.0014, 0.4)).b;
  // Flat undersides near the skyline, rounded crowns above.
  float lift = smoothstep(0.035, 0.075, el) * (1.0 - smoothstep(0.16, 0.62, el));
  return broad * 0.95 + puffs * 0.5 + fine * 0.16 - 1.02 + lift * 0.2 - (1.0 - lift) * 0.35;
}
float ridge(float az, float n, float seed) {
  return texture2D(uNoise, vec2(az * n, seed)).r * 0.75
    + texture2D(uNoise, vec2(az * n * 3.0, seed + 0.31)).g * 0.25;
}
void main() {
  vec3 d = normalize(vDir);
  float el = d.y, h = max(el, 0.0);
  float az = atan(d.z, d.x) / 6.2831853;
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
  col = mix(col, uZenith, smoothstep(0.1, 0.8, h));

  float s = max(dot(d, uSunDir), 0.0);
  col += uGlow * (pow(s, 5.0) * 0.16 + pow(s, 48.0) * 0.3);

  if (uNight > 0.3 && el > 0.0) {
    vec3 q = d * 130.0;
    vec3 cell = floor(q);
    float r = fract(sin(dot(cell, vec3(12.98, 78.23, 37.72))) * 43758.5453);
    vec3 off = fract(q) - 0.5;
    float star = step(0.966, r) * smoothstep(0.32, 0.0, length(off));
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.6 + r * 900.0);
    col += star * twinkle * smoothstep(0.3, 1.0, uNight) * smoothstep(0.02, 0.12, el) * 0.95;
    // Now and then a shooting star crosses the sky.
    float turn = floor(uTime / 6.5), since = fract(uTime / 6.5) * 6.5;
    vec2 luck = fract(sin(vec2(turn * 12.98, turn * 78.23)) * 43758.5453);
    vec2 path = normalize(vec2(luck.x > 0.5 ? 1.0 : -1.0, -0.34));
    vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    // Start on the side it comes from, inside the part of the sky in view.
    float facing = atan(ahead.z, ahead.x) / 6.2831853;
    vec2 start = vec2(facing - path.x * (0.02 + luck.y * 0.07), 0.13 + luck.y * 0.14);
    vec2 here = vec2((fract(az - start.x + 0.5) - 0.5) * 6.28, el - start.y);
    float along = dot(here, path), head = since * 0.85;
    float trail = step(0.02, since) * smoothstep(head - 0.3, head, along) * step(along, head);
    col += trail * smoothstep(0.0032, 0.0, abs(dot(here, vec2(-path.y, path.x)))) * smoothstep(0.75, 0.35, since) * smoothstep(0.75, 1.0, uNight);
  }

  float disc = smoothstep(0.99905, 0.99935, s);
  float crater = texture2D(uNoise, d.xy * 5.0).r;
  vec3 body = mix(vec3(1.0, 0.97, 0.88), vec3(0.93, 0.95, 1.0) * (0.72 + crater * 0.4), step(0.9, uNight));
  col = mix(col, body, disc);

  // High, thin cloud.
  if (el > 0.02) {
    vec2 plane = d.xz / (el + 0.22);
    float wisps = texture2D(uNoise, plane * vec2(0.12, 0.3) + uTime * 0.0006).r * 0.65
      + texture2D(uNoise, plane * vec2(0.3, 0.8) + uTime * 0.001).g * 0.35;
    float veil = smoothstep(0.5, 0.78, wisps) * smoothstep(0.1, 0.42, el) * 0.42;
    col = mix(col, uCloudLit, veil);
  }

  // Banks of cumulus, lit from the direction of the sun.
  if (el > 0.0 && el < 0.7) {
    vec2 p = vec2(az, el / 6.2831853 * 1.35) * 5.0;
    float body0 = cumulus(p, el);
    float cover = smoothstep(0.0, 0.085, body0);
    if (cover > 0.0) {
      vec3 side = normalize(vec3(-d.z, 0.0, d.x));
      vec2 toSun = normalize(vec2(dot(uSunDir, side), uSunDir.y + 0.35));
      float ahead = cumulus(p + toSun * 0.045, el + toSun.y * 0.045);
      float lit = clamp(0.62 + (body0 - ahead) * 2.4, 0.0, 1.0);
      lit *= mix(0.72, 1.0, smoothstep(0.04, 0.2, el));
      vec3 cloud = mix(uCloudShade, uCloudLit, lit) + uGlow * pow(s, 10.0) * 0.22 * (1.0 - cover * 0.6);
      // Distance softens the lowest clouds into the haze.
      cloud = mix(uHorizon, cloud, smoothstep(0.02, 0.17, el) * 0.8 + 0.18);
      col = mix(col, cloud, cover * 0.94);
    }
  }

  // Three ridgelines, each paler with distance and standing in valley mist.
  float r1 = 0.03 + ridge(az, 3.0, 0.12) * 0.145;
  float r2 = 0.012 + ridge(az, 5.0, 0.47) * 0.105;
  float r3 = 0.0 + ridge(az, 8.0, 0.78) * 0.066;
  float aa = fwidth(el) + 0.0004;
  vec3 far1 = mix(uHorizon, uRidge, 0.4), far2 = mix(uHorizon, uRidge, 0.62), far3 = mix(uHorizon, uRidge, 0.84);
  col = mix(col, mix(uHorizon, far1, smoothstep(-0.01, 0.115, el)), smoothstep(aa, -aa, el - r1));
  col = mix(col, mix(uHorizon, far2, smoothstep(-0.01, 0.075, el)), smoothstep(aa, -aa, el - r2));
  col = mix(col, mix(uHorizon, far3, smoothstep(-0.012, 0.045, el)), smoothstep(aa, -aa, el - r3));
  col = mix(uHorizon, col, smoothstep(-0.004, 0.004, el));

  // Break up banding in the gradients.
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: air,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  return (
    // Drawn after the land, so hidden sky costs nothing.
    <mesh material={material} renderOrder={60} frustumCulled={false}>
      <sphereGeometry args={[10, 32, 20]} />
    </mesh>
  );
}
