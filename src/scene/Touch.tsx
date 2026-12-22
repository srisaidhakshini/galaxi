import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { air } from "./atmosphere";
import { riverDistance, WATER_LEVEL, type World } from "./layout";
import { puff } from "./Puffs";

/** Where the pointer meets the ground, shared with the animals. */
export const touch = {
  x: 1e4,
  z: 1e4,
  /** Village time of the last pointer move. */
  moved: -99,
};
/** Everything that enjoys being petted. */
export interface Pet {
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Seconds left of a happy hop. */
  hop: number;
}
export const HOP = 0.5;
export const pets = new Set<readonly Pet[]>();
const CONTROLS =
  "button, a, input, label, summary, select, textarea, .companion-card, .detail-panel";

/** Lets the land answer the pointer: water splashes and petals fly. */
export function Touch({ world, motion }: { world: World; motion: boolean }) {
  const { gl, camera } = useThree();
  const tools = useMemo(
    () => ({
      caster: new THREE.Raycaster(),
      ground: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      hit: new THREE.Vector3(),
      middle: new THREE.Vector3(),
      at: new THREE.Vector2(),
    }),
    [],
  );
  useEffect(() => {
    if (!motion) return;
    let fresh = false,
      down = { x: 0, y: 0 };
    const aim = (e: PointerEvent) => {
      const box = gl.domElement.getBoundingClientRect(),
        x = (e.clientX - box.left) / box.width,
        y = (e.clientY - box.top) / box.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return false;
      if (e.target instanceof Element && e.target.closest(CONTROLS))
        return false;
      tools.at.set(x * 2 - 1, 1 - y * 2);
      return true;
    };
    const cast = () => {
      tools.caster.setFromCamera(tools.at, camera);
      const p = tools.caster.ray.intersectPlane(tools.ground, tools.hit);
      if (p) {
        touch.x = p.x;
        touch.z = p.z;
      }
      return p;
    };
    const move = (e: PointerEvent) => {
      // At most one look per frame, however fast the pointer reports.
      if (fresh || e.pointerType === "touch" || !aim(e)) return;
      fresh = true;
      requestAnimationFrame(() => {
        fresh = false;
        if (cast()) touch.moved = air.uTime.value;
      });
    };
    const petted = (ray: THREE.Ray) => {
      let best: Pet | undefined,
        nearest = 60;
      for (const flock of pets)
        for (const p of flock) {
          tools.middle.set(p.x, p.y + p.scale * 0.4, p.z);
          const far = tools.middle.distanceTo(ray.origin);
          if (
            far < nearest &&
            ray.distanceToPoint(tools.middle) < 0.14 + p.scale * 0.38
          ) {
            best = p;
            nearest = far;
          }
        }
      return best;
    };
    let petting = false;
    const click = (e: MouseEvent) => {
      if (petting) e.stopPropagation();
      petting = false;
    };
    const press = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const release = (e: PointerEvent) => {
      // A drag moves the camera; only a still press is a tap.
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      if (e.button || !aim(e)) return;
      const p = cast();
      const pet = petted(tools.caster.ray);
      if (pet) {
        pet.hop = HOP;
        puff("heart", { x: pet.x, y: pet.y + pet.scale * 0.8, z: pet.z }, 4);
        // The click was for the animal, not for the ground behind it.
        petting = true;
        setTimeout(() => (petting = false));
        return;
      }
      if (!p || p.distanceTo(camera.position) > 90) return;
      if (world.districts.some((d) => Math.hypot(p.x - d.x, p.z + 0.4) < 2))
        puff("splash", { x: p.x, y: 0.5, z: p.z + 0.4 }, 16, 1.25);
      else if (riverDistance(world.river, p.x, p.z) < 2.6)
        puff("splash", { x: p.x, y: WATER_LEVEL, z: p.z }, 14, 1.15);
      else {
        puff("petal", { x: p.x, y: 0.1, z: p.z }, 6, 0.55);
        puff("dust", { x: p.x, y: 0.08, z: p.z }, 4);
      }
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", press, { passive: true });
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("click", click, true);
      touch.moved = -99;
    };
  }, [gl, camera, motion, tools, world]);
  return null;
}
