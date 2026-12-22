import * as THREE from "three";
import { airGlsl, airShared } from "./atmosphere";
import * as textures from "./textures";

/** Materials are created once and shared by every house and worker. */
function once<T>(make: () => T) {
  let value: T | undefined;
  return () => (value ??= make());
}

const rootGlsl = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
  vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif`;
/** Move vertices on the graphics card. The code may use \`root\` and \`transformed\`. */
export function moving<T extends THREE.Material>(
  material: T,
  key: string,
  code: string,
  declare = "",
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, airShared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${airGlsl}\n${declare}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n${rootGlsl}\n${code}`,
      );
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** Move foliage with the same gusts that cross the grass. */
export function windy<T extends THREE.Material>(material: T, strength: number) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, airShared);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${airGlsl}\nvarying float vShade;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        ${rootGlsl}
        #ifdef USE_INSTANCING
          transformed *= grown(root.xz);
        #endif
        float reach = max(position.y, 0.0);
        float push = gust(root.xz);
        float flutter = sin(uTime * 2.6 + position.x * 5.0 + position.y * 3.0 + root.x) * 0.35
          + sin(uTime * 1.1 + root.z) * 0.5;
        transformed.xz += vec2(0.8, 0.45) * (push * 1.3 + flutter * 0.4) * reach * ${strength.toFixed(3)};
        vShade = cloudShade(root.xz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vShade;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb *= vShade;",
      )
      // Thin leaves glow through, so both faces share one soft normal.
      .replace(
        "#include <normal_fragment_begin>",
        "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;",
      );
  };
  material.customProgramCacheKey = () => `windy-${strength}`;
  return material;
}

export const mats = {
  plaster: once(
    () =>
      new THREE.MeshLambertMaterial({
        ...textures.plaster(),
        vertexColors: true,
      }),
  ),
  timber: once(
    () =>
      new THREE.MeshLambertMaterial({
        ...textures.timber(),
        vertexColors: true,
      }),
  ),
  bark: once(() =>
    moving(
      new THREE.MeshLambertMaterial({
        ...textures.timber(),
        vertexColors: true,
      }),
      "bark",
      "transformed *= grown(root.xz);",
    ),
  ),
  /** Flags and washing. uv.y is 1 where the cloth is pinned. */
  cloth: once(() =>
    moving(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      "cloth",
      /* glsl */ `
      float loose = 1.0 - uv.y;
      vec3 hang = (modelMatrix * vec4(position, 1.0)).xyz;
      float blow = gust(hang.xz) * 0.5 + 0.5;
      float wave = sin(uTime * 3.1 + hang.x * 3.4 + hang.z * 2.7 - loose * 2.2)
        + 0.5 * sin(uTime * 5.3 + hang.x * 6.0 + loose * 3.0);
      transformed += normal * loose * (blow * 0.2 + wave * (0.05 + blow * 0.08));
      transformed.y += loose * loose * blow * 0.09;`,
    ),
  ),
  /** Weathervanes swing about their own post to follow the wind. */
  vane: once(() =>
    moving(
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      "vane",
      /* glsl */ `
      float swing = gust(root.xz) * 1.9 + sin(uTime * 0.7 + root.x) * 0.25;
      transformed.xz = mat2(cos(swing), sin(swing), -sin(swing), cos(swing)) * transformed.xz;`,
    ),
  ),
  /** Tall garden plants nod instead of thrashing. */
  stalk: once(() =>
    windy(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      0.07,
    ),
  ),
  stone: once(
    () =>
      new THREE.MeshLambertMaterial({
        ...textures.masonry(),
        vertexColors: true,
      }),
  ),
  /** Smooth stone, for paving that already has shaped edges. */
  slab: once(
    () =>
      new THREE.MeshLambertMaterial({ ...textures.clay(), vertexColors: true }),
  ),
  clay: once(
    () =>
      new THREE.MeshStandardMaterial({
        ...textures.clay(),
        vertexColors: true,
        roughness: 0.72,
        side: THREE.DoubleSide,
      }),
  ),
  sail: once(
    () =>
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        emissive: "#5c4a33",
      }),
  ),
  /** Balloon silk, glowing from within after dark. */
  balloon: once(
    () =>
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        emissive: "#ff9a4d",
        emissiveIntensity: 0,
      }),
  ),
  flame: once(
    () =>
      new THREE.SpriteMaterial({
        map: textures.softSpot(),
        color: "#ffb253",
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
  ),
  dark: once(() => new THREE.MeshLambertMaterial({ color: "#2f4a4b" })),
  paint: once(() => new THREE.MeshLambertMaterial({ vertexColors: true })),
  metal: once(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.35,
      }),
  ),
  leaf: once(() =>
    windy(
      new THREE.MeshLambertMaterial({
        map: textures.leaves(),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        vertexColors: true,
      }),
      0.045,
    ),
  ),
  needles: once(() =>
    windy(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.02),
  ),
  flower: once(() =>
    windy(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      0.3,
    ),
  ),
  window: once(() => {
    const map = textures.room();
    return new THREE.MeshStandardMaterial({
      map,
      color: "#8fa9b0",
      emissive: "#ffc27a",
      emissiveMap: map,
      emissiveIntensity: 0.12,
      roughness: 0.12,
      metalness: 0.1,
    });
  }),
  bulb: once(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffe9c4",
        emissive: "#ffa03c",
        emissiveIntensity: 0.3,
        roughness: 0.4,
      }),
  ),
  /** Warm light that falls from a window or lamp onto the ground. */
  pool: once(
    () =>
      new THREE.MeshBasicMaterial({
        map: textures.softSpot(),
        color: "#ffae5c",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
  ),
  halo: once(
    () =>
      new THREE.SpriteMaterial({
        map: textures.softSpot(),
        color: "#ffc27a",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
  ),
};

/** Lamps and windows follow the time of day. */
export function lightLamps(night: number) {
  mats.window().emissiveIntensity = 0.1 + night * 1.75;
  mats.bulb().emissiveIntensity = 0.2 + night * 1.5;
  mats.pool().opacity = night * 0.34;
  mats.halo().opacity = night * 0.85;
  mats.balloon().emissiveIntensity = night * 0.42;
  // Moonlight is blue; hold the lavender back from turning electric.
  mats.stalk().color.setRGB(1 + night * 0.5, 1 + night * 0.15, 1 - night * 0.5);
}
