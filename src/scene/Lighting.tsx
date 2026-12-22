import { useMemo, useRef, useLayoutEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { air, blendAtmosphere, light, type Mood } from "./atmosphere";
import { lightLamps } from "./materials";
import type { World } from "./layout";

/** Sun, sky light and haze. Shadows stay sharp by following the view. */
export function Lighting({
  mood,
  motion,
  world,
}: {
  mood: Mood;
  motion: boolean;
  world: World;
}) {
  const sun = useRef<THREE.DirectionalLight>(null),
    sky = useRef<THREE.HemisphereLight>(null),
    lamp = useRef<THREE.PointLight>(null),
    started = useRef(false),
    reach = useRef(0),
    frame = useRef(0);
  const { scene } = useThree();
  const controls = useThree((s) => s.controls) as {
    target?: THREE.Vector3;
  } | null;
  const fog = useMemo(() => new THREE.Fog("#ffffff", 60, 620), []);
  // Fog is part of each shader, so it has to be there before they are built.
  useLayoutEffect(() => {
    scene.fog = fog;
  }, [scene, fog]);
  const basis = useMemo(
    () => ({
      side: new THREE.Vector3(),
      up: new THREE.Vector3(),
      at: new THREE.Vector3(),
    }),
    [],
  );
  useFrame(({ camera, size, gl }, dt) => {
    const delta = Math.min(dt, 0.05);
    if (motion) air.uTime.value += delta;
    blendAtmosphere(
      mood,
      motion && started.current ? 1 - Math.exp(-2.6 * delta) : 1,
    );
    started.current = true;
    const night = air.uNight.value;
    lightLamps(night);
    if (camera instanceof THREE.PerspectiveCamera)
      air.uPointScale.value =
        (size.height * gl.getPixelRatio()) /
        (2 * Math.tan((camera.fov * Math.PI) / 360));

    const target = controls?.target ?? basis.at.set(0, 0, 0),
      distance = camera.position.distanceTo(target);
    const h = air.uHorizon.value;
    fog.color.setRGB(h.r, h.g, h.b, THREE.SRGBColorSpace);
    fog.near = 45 + distance;
    fog.far = 560 + distance;
    air.uFog.value.set(fog.near, fog.far);
    if (scene.fog !== fog) scene.fog = fog;

    if (sky.current) {
      sky.current.color.copy(light.sky);
      sky.current.groundColor.copy(light.ground);
      sky.current.intensity = light.fill;
    }
    const s = sun.current;
    if (s) {
      // Redrawing every shadow is costly, and half as often looks the same.
      gl.shadowMap.autoUpdate = false;
      if (frame.current++ % 2 === 0) gl.shadowMap.needsUpdate = true;
      // Shadows arrive with the plants that cast them.
      s.shadow.intensity = Math.min(1, air.uBloom.value / 60);
      s.color.copy(light.sun);
      s.intensity = light.power;
      // Fixed steps and whole-texel moves keep shadow edges from crawling.
      const wanted =
        [16, 24, 36, 56, 90].find((r) => r >= distance * 0.82) ?? 130;
      const shadow = s.shadow.camera;
      if (reach.current !== wanted) {
        reach.current = wanted;
        shadow.left = shadow.bottom = -wanted;
        shadow.right = shadow.top = wanted;
        shadow.near = 1;
        shadow.far = 320;
        shadow.updateProjectionMatrix();
      }
      const texel = (wanted * 2) / s.shadow.mapSize.x,
        dir = air.uSunDir.value;
      basis.side.set(0, 1, 0).cross(dir).normalize();
      basis.up.copy(dir).cross(basis.side);
      const a = Math.round(target.dot(basis.side) / texel) * texel,
        b = Math.round(target.dot(basis.up) / texel) * texel,
        c = target.dot(dir);
      s.target.position
        .set(0, 0, 0)
        .addScaledVector(basis.side, a)
        .addScaledVector(basis.up, b)
        .addScaledVector(dir, c);
      s.position.copy(s.target.position).addScaledVector(dir, 150);
      s.target.updateMatrixWorld();
    }
    if (lamp.current) {
      const nearest = world.districts.reduce((best, d) =>
        Math.abs(d.x - target.x) < Math.abs(best.x - target.x) ? d : best,
      );
      lamp.current.position.set(nearest.x, 3.4, 0);
      lamp.current.intensity = night * 62;
    }
  });
  return (
    <>
      <hemisphereLight ref={sky} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={3}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
      />
      <pointLight ref={lamp} color="#ffb163" distance={26} decay={1.7} />
    </>
  );
}
