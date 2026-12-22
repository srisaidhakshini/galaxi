import React, {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  createContext,
  useContext,
  useMemo,
} from "react";
import { ChatHouse } from "./VillageCraft";
import { Icon } from "./Icon";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import {
  districtPosition,
  habitatPosition,
  districtDepth,
} from "./districtLayout";
import { VillageLandscape, siteColours } from "./Scenery";
import { bake, box, type Part } from "./scene/bake";
import { air, type Mood } from "./scene/atmosphere";
import { Critters } from "./scene/Critters";
import { Land } from "./scene/Land";
import { Puffs, puff } from "./scene/Puffs";
import {
  buildWorld,
  frontView,
  type District,
  type World,
} from "./scene/layout";
import { Landmarks } from "./scene/Landmarks";
import { Lighting } from "./scene/Lighting";
import { River } from "./scene/River";
import { Wildlife } from "./scene/Life";
import { mats } from "./scene/materials";
import { Sky } from "./scene/Sky";
import { Touch } from "./scene/Touch";
import { Preparing, Warmup } from "./scene/Warmup";
import {
  domeScale,
  habitatPromptCount,
  habitatFeatures,
} from "../shared/habitatGrowth";
import { workerPose } from "./workerMotion";
import {
  terminal,
  currentObservedChat,
  type Project,
  type Task,
  type Worker,
  type ObservedChat,
  type Habitat,
} from "../shared/domain";
const VillageExtent = createContext(0);
const LabelPortal = createContext<React.RefObject<HTMLDivElement> | undefined>(
  undefined,
);
function Label(props: React.ComponentProps<typeof Html>) {
  const portal = useContext(LabelPortal);
  return <Html {...props} portal={portal} zIndexRange={[10, 0]} />;
}
const palette = [
  "#f07869",
  "#55b7d2",
  "#f3b744",
  "#9b86e5",
  "#e780b7",
  "#579adb",
];
export const plotPosition = districtPosition;
/** Rises from 0 to 1 with one soft overshoot. */
export const spring = (t: number) =>
  t <= 0
    ? 0
    : t >= 1
      ? 1
      : 1 - Math.exp(-6.2 * t) * Math.cos(t * 9.2) * (1 - t);
const look = new THREE.Vector3();
/** Several small pieces that move together, drawn as one mesh. */
function Pieces({ parts, shadow = true }: { parts: Part[]; shadow?: boolean }) {
  // Pieces are rebuilt only when a shape or colour really changes.
  const key = parts
    .map((p) => `${p.geo.uuid}${p.color}${p.at}${p.turn}${p.scale}`)
    .join("|");
  const geometry = useMemo(() => bake(parts), [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      material={mats.paint()}
      castShadow={shadow}
      receiveShadow
      dispose={null}
    />
  );
}
const sphere = new THREE.SphereGeometry(1, 16, 12),
  bead = new THREE.SphereGeometry(1, 8, 6),
  hairShape = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, 1.8),
  hatShape = new THREE.SphereGeometry(
    1,
    20,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  ),
  brimShape = new THREE.CylinderGeometry(0.252, 0.262, 0.024, 24),
  torsoShape = new THREE.CapsuleGeometry(0.16, 0.15, 6, 16),
  thighShape = new THREE.CapsuleGeometry(0.068, 0.13, 4, 10),
  shinShape = new THREE.CapsuleGeometry(0.06, 0.1, 4, 10),
  sleeveShape = new THREE.CapsuleGeometry(0.058, 0.13, 4, 10),
  smileShape = new THREE.TorusGeometry(0.042, 0.009, 5, 12, Math.PI).rotateZ(
    Math.PI,
  ),
  curlShape = new THREE.TorusGeometry(0.12, 0.05, 7, 14);
/** World position of a point on a worker, for dust and sparks. */
const spot = new THREE.Vector3();
export function Person({
  worker,
  badged = true,
  index,
  onClick,
  motion,
  onPlacement,
  placedBricks = 0,
  siteScale = 1,
}: {
  worker: Worker;
  /** Show the status badge above the hat. */
  badged?: boolean;
  index: number;
  onClick: () => void;
  motion: boolean;
  onPlacement?: () => void;
  placedBricks?: number;
  siteScale?: number;
}) {
  const root = useRef<THREE.Group>(null),
    body = useRef<THREE.Group>(null),
    head = useRef<THREE.Group>(null),
    leftHip = useRef<THREE.Group>(null),
    rightHip = useRef<THREE.Group>(null),
    leftKnee = useRef<THREE.Group>(null),
    rightKnee = useRef<THREE.Group>(null),
    leftArm = useRef<THREE.Group>(null),
    rightArm = useRef<THREE.Group>(null),
    forearm = useRef<THREE.Group>(null),
    brick = useRef<THREE.Group>(null),
    hammer = useRef<THREE.Group>(null),
    board = useRef<THREE.Group>(null),
    screen = useRef<THREE.Group>(null),
    eyes = useRef<THREE.Group>(null);
  const greeting = useRef(false),
    cheer = useRef(0),
    footfall = useRef(0),
    struck = useRef(false),
    appear = useRef(motion ? -0.55 - index * 0.12 : 1);
  const age = useRef(index * 2.3),
    gait = useRef(index * 1.7),
    previousStatus = useRef(worker.status),
    previousItem = useRef(worker.observedItemId),
    placedCycle = useRef(-1),
    action = useRef("resting"),
    badge = useRef<HTMLButtonElement>(null);
  const waiting =
    worker.status.includes("waiting") || worker.status === "blocked";
  const ended = [
    "completed",
    "failed",
    "interrupted",
    "queued",
    "idle",
  ].includes(worker.status);
  const skin = ["#e7b58b", "#b67857", "#e6c4a4"][index % 3],
    shirt = waiting
      ? "#efb644"
      : worker.status === "failed"
        ? "#dc6b7e"
        : worker.role === "Lead"
          ? "#9673d8"
          : ["#4f9bb8", "#e18b54", "#6aa886", "#d07f97"][index % 4],
    hat = worker.role === "Lead" ? "#f6f1e4" : "#f5c445",
    hair = ["#5b3b28", "#2f2624", "#a8693a"][index % 3];
  useFrame(({ camera }, dt) => {
    if (!root.current || !body.current) return;
    const delta = Math.min(dt, 0.05);
    if (
      previousStatus.current !== worker.status ||
      previousItem.current !== worker.observedItemId
    ) {
      // Finished work earns a jump for joy.
      if (
        worker.status === "completed" &&
        previousStatus.current !== "completed" &&
        motion
      )
        cheer.current = 2.6;
      previousStatus.current = worker.status;
      previousItem.current = worker.observedItemId;
      placedCycle.current = -1;
      age.current = index * 2.3;
    }
    if (motion) age.current += delta;
    appear.current = motion ? Math.min(1, appear.current + delta * 1.5) : 1;
    root.current.scale.setScalar(
      1.65 * Math.max(0.001, spring(appear.current)),
    );
    const pose = workerPose(worker.status, age.current, index);
    const dx = pose.x * siteScale - root.current.position.x,
      dz = pose.z * siteScale - root.current.position.z,
      distance = Math.hypot(dx, dz);
    cheer.current = motion ? Math.max(0, cheer.current - delta) : 0;
    const cheering = cheer.current > 0,
      hailing = greeting.current || pose.action === "waiting";
    const walking =
      motion && distance > 0.001 && !cheering && !greeting.current;
    if (
      motion &&
      distance > 0.1 &&
      ["pickup", "placing", "hammering", "terminal", "measuring"].includes(
        pose.action,
      )
    )
      age.current = Math.max(0, age.current - delta);
    const step = Math.min(
      distance,
      delta * (pose.carrying ? 1.05 : pose.action === "strolling" ? 0.7 : 1.65),
    );
    if (walking) {
      root.current.position.x += (dx / distance) * step;
      root.current.position.z += (dz / distance) * step;
    }
    let heading = walking ? Math.atan2(dx, dz) : pose.heading;
    if (greeting.current || cheering) {
      // Turn to whoever is looking.
      root.current.getWorldPosition(spot);
      root.current.parent!.getWorldDirection(look);
      heading =
        Math.atan2(camera.position.x - spot.x, camera.position.z - spot.z) -
        Math.atan2(look.x, look.z);
    }
    if (motion) {
      const turn = Math.atan2(
        Math.sin(heading - root.current.rotation.y),
        Math.cos(heading - root.current.rotation.y),
      );
      root.current.rotation.y += turn * (1 - Math.exp(-9 * delta));
    }
    if (walking) {
      gait.current += step * 12;
      const stepping = Math.floor(gait.current / Math.PI);
      if (stepping !== footfall.current) {
        footfall.current = stepping;
        puff("dust", root.current.getWorldPosition(spot), 2, 0.7);
      }
    }
    const t = age.current,
      phase = gait.current,
      stride = walking ? Math.sin(phase) * (pose.carrying ? 0.58 : 0.8) : 0;
    const doing = motion && !walking,
      working = doing && pose.action === "hammering";
    if (
      doing &&
      pose.action === "placing" &&
      pose.progress > 0.6 &&
      placedCycle.current !== Math.floor(age.current / 18)
    ) {
      placedCycle.current = Math.floor(age.current / 18);
      onPlacement?.();
      puff("dust", root.current.localToWorld(spot.set(0, 0.12, 0.5)), 9, 1.1);
    }
    const bend =
      doing && (pose.action === "pickup" || pose.action === "placing")
        ? Math.sin(pose.progress * Math.PI) * 0.65
        : 0;
    body.current.rotation.x = THREE.MathUtils.damp(
      body.current.rotation.x,
      bend,
      10,
      delta,
    );
    body.current.rotation.z = motion
      ? walking
        ? Math.sin(phase) * 0.045
        : Math.sin(t * 1.5 + index) * 0.012
      : 0;
    body.current.position.y =
      (walking
        ? Math.abs(Math.cos(phase)) * 0.035
        : motion
          ? Math.sin(t * 2) * 0.006
          : 0) -
      bend * 0.13 +
      (cheering ? Math.abs(Math.sin(cheer.current * 6)) * 0.24 : 0);
    if (hammer.current && working) {
      // Sparks fly on every downstroke.
      const down = Math.sin(t * 10) < -0.2;
      if (down && !struck.current)
        puff("spark", root.current.localToWorld(spot.set(0.21, 0.42, 0.55)), 7);
      struck.current = down;
    }
    if (eyes.current) {
      // Everyone blinks in their own time.
      const blink = (t + index * 1.7) % 3.4;
      eyes.current.scale.y = motion && blink < 0.13 ? 0.12 : 1;
    }
    if (leftHip.current) leftHip.current.rotation.x = stride;
    if (rightHip.current) rightHip.current.rotation.x = -stride;
    if (leftKnee.current)
      leftKnee.current.rotation.x = walking
        ? Math.max(0, -Math.sin(phase)) * 0.8
        : bend * 0.6;
    if (rightKnee.current)
      rightKnee.current.rotation.x = walking
        ? Math.max(0, Math.sin(phase)) * 0.8
        : bend * 0.6;
    if (head.current) {
      head.current.rotation.y =
        motion && !working ? Math.sin(t * 0.75 + index) * 0.18 : 0;
      head.current.rotation.x = working ? 0.15 : bend * 0.25;
    }
    const carry = pose.carrying;
    if (leftArm.current) {
      const target = cheering
        ? -2.75
        : carry
          ? -1.05
          : doing && pose.action === "terminal"
            ? -0.85 + Math.sin(t * 12) * 0.05
            : doing && pose.action === "measuring"
              ? -0.8
              : walking
                ? -stride * 0.8
                : -0.1;
      leftArm.current.rotation.x = THREE.MathUtils.damp(
        leftArm.current.rotation.x,
        target,
        22,
        delta,
      );
    }
    if (rightArm.current) {
      const target = working
        ? -1.1 - Math.max(0, Math.sin(t * 10)) * 0.9
        : hailing || cheering
          ? -2.75
          : carry
            ? -1.05
            : doing && pose.action === "terminal"
              ? -0.85 - Math.sin(t * 12) * 0.05
              : doing && pose.action === "pickup"
                ? -bend * 1.1
                : walking
                  ? stride * 0.8
                  : -0.12;
      rightArm.current.rotation.x = THREE.MathUtils.damp(
        rightArm.current.rotation.x,
        target,
        22,
        delta,
      );
    }
    if (rightArm.current)
      rightArm.current.rotation.z = THREE.MathUtils.damp(
        rightArm.current.rotation.z,
        motion && (hailing || cheering) ? 0.2 + Math.sin(t * 8) * 0.3 : 0,
        18,
        delta,
      );
    if (forearm.current) {
      const target = working
        ? -0.3 - Math.max(0, Math.sin(t * 10)) * 0.5
        : carry
          ? -0.55
          : 0;
      forearm.current.rotation.x = THREE.MathUtils.damp(
        forearm.current.rotation.x,
        target,
        22,
        delta,
      );
    }
    if (brick.current) brick.current.visible = carry;
    if (hammer.current) hammer.current.visible = working;
    if (board.current)
      board.current.visible =
        doing && ["inspecting", "measuring", "waiting"].includes(pose.action);
    if (screen.current)
      screen.current.visible = doing && pose.action === "terminal";
    const activity = walking
      ? carry
        ? "Carrying materials"
        : "Walking"
      : pose.action;
    if (action.current !== activity) {
      action.current = activity;
      if (badge.current) badge.current.dataset.action = activity;
    }
  });
  const denim = "#4d6187";
  const limb = (
    side: number,
    hip: React.RefObject<THREE.Group | null>,
    knee: React.RefObject<THREE.Group | null>,
  ) => (
    <group ref={hip} position={[side * 0.09, 0.38, 0]}>
      <Pieces parts={[{ geo: thighShape, at: [0, -0.09, 0], color: denim }]} />
      <group ref={knee} position={[0, -0.2, 0]}>
        <Pieces
          parts={[
            { geo: shinShape, at: [0, -0.06, 0], color: denim },
            // Rolled hems over round-toed boots.
            {
              geo: bead,
              at: [0, -0.115, 0],
              scale: [0.074, 0.03, 0.074],
              color: "#7d90b5",
            },
            {
              geo: sphere,
              at: [0, -0.175, 0.03],
              scale: [0.078, 0.066, 0.118],
              color: "#7a4e33",
            },
            {
              geo: sphere,
              at: [0, -0.222, 0.032],
              scale: [0.08, 0.02, 0.122],
              color: "#d9c7a5",
            },
          ]}
        />
      </group>
    </group>
  );
  const arm = (
    <Pieces parts={[{ geo: sleeveShape, at: [0, -0.1, 0], color: shirt }]} />
  );
  const hand = (y: number): Part[] => [
    {
      geo: sleeveShape,
      at: [0, y + 0.1, 0],
      scale: [0.88, 0.8, 0.88],
      color: skin,
    },
    {
      geo: bead,
      at: [0, y + 0.175, 0],
      scale: [0.066, 0.026, 0.066],
      color: "#fff3df",
    },
    { geo: sphere, at: [0, y - 0.01, 0.01], scale: 0.062, color: skin },
  ];
  // Three ways to wear hair under a hard hat.
  const locks: Part[] =
    index % 3 === 1
      ? [
          {
            geo: sphere,
            at: [0, -0.06, -0.21],
            scale: [0.085, 0.1, 0.085],
            color: hair,
          },
        ]
      : index % 3 === 2
        ? [-1, 1].map((s) => ({
            geo: curlShape,
            at: [s * 0.15, -0.05, -0.02] as [number, number, number],
            turn: [0, Math.PI / 2, 0] as [number, number, number],
            scale: 0.72,
            color: hair,
          }))
        : [];
  return (
    <group
      ref={root}
      position={[(-1.5 + index * 0.4) * siteScale, 0.18, 1.55 * siteScale]}
      scale={1.65}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        greeting.current = true;
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        greeting.current = false;
        document.body.style.cursor = "auto";
      }}
    >
      <group ref={body}>
        {limb(-1, leftHip, leftKnee)}
        {limb(1, rightHip, rightKnee)}
        <Pieces
          parts={[
            {
              geo: torsoShape,
              at: [0, 0.57, 0],
              scale: [1, 1, 0.76],
              color: shirt,
            },
            // Dungarees with a bib, straps and brass buttons.
            {
              geo: sphere,
              at: [0, 0.44, 0],
              scale: [0.172, 0.125, 0.136],
              color: denim,
            },
            box([0, 0.56, 0.112], [0.2, 0.2, 0.03], denim),
            box([0, 0.545, 0.13], [0.1, 0.08, 0.016], "#5c719a"),
            ...[-0.08, 0.08].flatMap((x) => [
              box([x, 0.68, 0.098], [0.036, 0.15, 0.03], denim, [-0.3, 0, 0]),
              {
                geo: bead,
                at: [x, 0.635, 0.13] as [number, number, number],
                scale: [0.015, 0.015, 0.008] as [number, number, number],
                color: "#f0c868",
              },
            ]),
            // Neckerchief and tool pouch.
            {
              geo: sphere,
              at: [0, 0.755, 0.01],
              scale: [0.115, 0.045, 0.1],
              color: ["#e8705a", "#f5c04e", "#fff3dc"][index % 3],
            },
            box([0.175, 0.43, 0.02], [0.055, 0.12, 0.12], "#9a6b42"),
            box([0.175, 0.5, 0.02], [0.065, 0.03, 0.13], "#835633"),
          ]}
        />
        <group ref={head} position={[0, 0.93, 0]}>
          <Pieces
            parts={[
              {
                geo: sphere,
                scale: [0.196, 0.186, 0.182],
                color: skin,
              },
              ...[-1, 1].map((x) => ({
                geo: sphere,
                at: [x * 0.194, -0.01, 0] as [number, number, number],
                scale: [0.026, 0.045, 0.036] as [number, number, number],
                color: skin,
              })),
              {
                geo: hairShape,
                at: [0, 0.008, -0.014],
                turn: [-0.46, 0, 0],
                scale: [0.205, 0.198, 0.194],
                color: hair,
              },
              ...locks,
              {
                geo: bead,
                at: [0, -0.024, 0.186],
                scale: [0.026, 0.022, 0.022],
                color: skin,
              },
              // Rosy cheeks and a smile.
              ...[-1, 1].map((x) => ({
                geo: bead,
                at: [x * 0.108, -0.045, 0.143] as [number, number, number],
                scale: [0.034, 0.024, 0.016] as [number, number, number],
                color: "#ee9180",
              })),
              { geo: smileShape, at: [0, -0.06, 0.171], color: "#94473c" },
              {
                geo: hatShape,
                at: [0, 0.062, -0.004],
                scale: [0.217, 0.196, 0.212],
                color: hat,
              },
              { geo: brimShape, at: [0, 0.07, 0.022], color: hat },
              box([0, 0.25, -0.004], [0.055, 0.05, 0.26], hat),
              {
                geo: bead,
                at: [0, 0.135, 0.196],
                scale: [0.036, 0.036, 0.014],
                color: "#7fd0c8",
              },
            ]}
          />
          <group ref={eyes} position={[0, 0.014, 0]}>
            <Pieces
              shadow={false}
              parts={[-1, 1].flatMap((x) => [
                {
                  geo: bead,
                  at: [x * 0.066, 0, 0.166] as [number, number, number],
                  scale: [0.024, 0.033, 0.016] as [number, number, number],
                  color: "#2c2425",
                },
                {
                  geo: bead,
                  at: [x * 0.066 + 0.008, 0.012, 0.181] as [
                    number,
                    number,
                    number,
                  ],
                  scale: 0.008,
                  color: "#ffffff",
                },
              ])}
            />
          </group>
        </group>
        <group ref={leftArm} position={[-0.21, 0.72, 0]}>
          {arm}
          <Pieces parts={hand(-0.35)} />
        </group>
        <group ref={rightArm} position={[0.21, 0.72, 0]}>
          {arm}
          <group ref={forearm} position={[0, -0.21, 0]}>
            <Pieces parts={hand(-0.15)} />
            <group ref={hammer} position={[0, -0.18, 0.07]} visible={false}>
              <Pieces
                parts={[
                  box([0, 0, 0.08], [0.04, 0.04, 0.32], "#a97c50"),
                  box([0, 0, 0.24], [0.21, 0.09, 0.09], "#6f7f8c"),
                ]}
              />
            </group>
          </group>
        </group>
        <group ref={brick} position={[0, 0.63, 0.37]} visible={false}>
          <Pieces
            parts={[
              box([0, 0, 0], [0.4, 0.09, 0.23], "#c97a58"),
              box([0.01, 0.1, 0], [0.38, 0.09, 0.23], "#d98f69"),
            ]}
          />
        </group>
        <group ref={board} position={[0, 0.56, 0.34]} visible={false}>
          <Pieces
            parts={[
              box([0, 0, 0], [0.34, 0.03, 0.3], "#a97c50"),
              box([0, 0.02, 0.01], [0.29, 0.012, 0.25], "#fbf5e6"),
              ...[-0.06, 0, 0.06].map((z) =>
                box([0, 0.028, z], [0.2, 0.006, 0.012], "#7f97a6"),
              ),
            ]}
          />
        </group>
        <group ref={screen} position={[0, 0.56, 0.34]} visible={false}>
          <Pieces
            parts={[
              box([0, 0, 0], [0.38, 0.03, 0.28], "#6c7580"),
              box([0, 0.14, 0.11], [0.38, 0.25, 0.025], "#3c4650"),
              box([0, 0.14, 0.095], [0.33, 0.2, 0.01], "#8fe3c8"),
            ]}
          />
        </group>
      </group>
      {badged && (
        <Label position={[0, 1.4, 0]} center>
          <button
            ref={badge}
            className={`worker-state ${waiting ? "attention" : ""}`}
            data-state={worker.status}
            data-action="resting"
            data-placed-bricks={placedBricks}
            aria-label={`${worker.id}: ${worker.status}`}
            title={`${worker.id}: ${worker.status} — ${worker.latest}`}
            onClick={onClick}
          >
            {waiting
              ? "!"
              : ended
                ? "✓"
                : worker.status === "editing"
                  ? "⚒"
                  : "↗"}
            <span className="worker-caption">
              {worker.id} · {worker.status}
            </span>
          </button>
        </Label>
      )}
    </group>
  );
}

/** A slowly turning ring of light marks the chosen house. */
function HouseRing({ color, motion }: { color: string; motion: boolean }) {
  const ring = useRef<THREE.Mesh>(null);
  const geometry = useMemo(
    () =>
      bake(
        Array.from({ length: 20 }, (_, i) => ({
          geo: new THREE.RingGeometry(
            3.28,
            3.36,
            6,
            1,
            (i / 20) * Math.PI * 2,
            (Math.PI * 2) / 20 - 0.09,
          ),
          color: "#ffffff",
        })),
      ),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, dt) => {
    if (ring.current && motion)
      ring.current.rotation.z += Math.min(dt, 0.05) * 0.16;
  });
  return (
    <mesh
      ref={ring}
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.1, 0.25]}
    >
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}
function hasVillageSite(h: Habitat) {
  return (
    !!h.chatThreadId || h.members.length > 0 || (h.constructionStage ?? 5) > 0
  );
}
function HabitatHouse({
  current,
  habitat,
  workers,
  ownedTasks,
  selected,
  onSelect,
  onWorker,
  motion,
}: {
  current: boolean;
  habitat: Habitat;
  workers: Worker[];
  ownedTasks: Task[];
  selected: boolean;
  onSelect: () => void;
  onWorker: (w: Worker) => void;
  motion: boolean;
}) {
  const promptCount = habitatPromptCount(habitat);
  const size = domeScale(promptCount);
  const initialSize = useRef(motion ? 0.001 : size);
  const structure = useRef<THREE.Group>(null);
  const sitePosition = habitatPosition(habitat.plot);
  // Houses pop up one after another, nearest the square first.
  const risen = useRef(
      motion
        ? -0.35 -
            Math.hypot(sitePosition[0], sitePosition[2]) * 0.05 -
            habitat.plot * 0.1
        : 1,
    ),
    settled = useRef(!motion),
    base = useRef(size),
    squash = useRef({ at: 0, speed: 0 });
  useFrame((_, dt) => {
    const s = structure.current;
    if (!s) return;
    const delta = Math.min(dt, 0.05);
    base.current = motion
      ? THREE.MathUtils.damp(base.current, size, 4, delta)
      : size;
    risen.current = motion ? Math.min(1, risen.current + delta * 1.15) : 1;
    if (!settled.current && risen.current > 0.16) {
      settled.current = true;
      s.getWorldPosition(look);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        puff(
          "dust",
          {
            x: look.x + Math.cos(a) * 2 * size,
            y: 0.15,
            z: look.z + Math.sin(a) * 2 * size,
          },
          4,
          2.4,
        );
      }
    }
    const q = squash.current;
    q.speed += (-q.at * 190 - q.speed * 11) * delta;
    q.at = motion ? q.at + q.speed * delta : 0;
    const k = Math.max(0.001, spring(risen.current)) * base.current;
    s.scale.set(k * (1 - q.at * 0.5), k * (1 + q.at), k * (1 - q.at * 0.5));
  });
  const wasSelected = useRef(selected);
  useEffect(() => {
    if (selected && !wasSelected.current && motion && structure.current) {
      squash.current.speed = 1.9;
      structure.current.getWorldPosition(look);
      puff("petal", { x: look.x, y: 2.6 * size, z: look.z }, 34);
    }
    wasSelected.current = selected;
  }, [selected]);
  const [hovered, setHovered] = useState(false);
  const [bricks, setBricks] = useState<Record<string, number>>({});
  const [stage, setStage] = useState(habitat.constructionStage ?? 5);
  const targetStage = habitat.constructionStage ?? 5;
  useEffect(() => {
    if (stage >= targetStage) return;
    const timer = setTimeout(
      () => setStage((n) => Math.min(targetStage, n + 1)),
      1700,
    );
    return () => clearTimeout(timer);
  }, [stage, targetStage]);
  const features = habitatFeatures(promptCount, stage);
  const siteColour = siteColours[habitat.plot % siteColours.length];
  const busy =
    workers.some((w) =>
      [
        "editing",
        "checking",
        "running commands",
        "inspecting",
        "planning",
      ].includes(w.status),
    ) || ownedTasks.some((t) => !terminal(t.status));
  return (
    <group
      position={sitePosition}
      rotation={[0, Math.atan2(-sitePosition[0], -sitePosition[2]), 0]}
    >
      <group ref={structure} scale={initialSize.current}>
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            // A small hop says this can be chosen.
            if (!hovered && motion) squash.current.speed = 0.75;
            setHovered(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHovered(false);
            document.body.style.cursor = "auto";
          }}
        >
          <ChatHouse
            position={[0, 0, 0]}
            color={
              ["#f6e6c8", "#f3ead6", "#f2d3b8", "#e6ead2"][habitat.plot % 4]
            }
            accent={shutterColours[habitat.plot % shutterColours.length]}
            variant={habitat.plot}
            smoke={busy || habitat.plot % 3 === 1}
            open={selected || hovered}
            motion={motion}
          />
          {(selected || current || hovered) && (
            <HouseRing
              color={selected || current ? "#ffd06b" : siteColour}
              motion={motion}
            />
          )}
          {busy && stage >= 1 && stage < 5 && (
            <Pieces
              parts={[
                ...[-0.6, 0.6].flatMap((z) =>
                  [2.05, 2.65].map((x) =>
                    box([x, 1.2, z], [0.06, 2.4, 0.06], "#d3a469"),
                  ),
                ),
                box([2.35, 1.15, 0], [0.62, 0.06, 1.4], "#c09058"),
                box([2.35, 2.1, 0], [0.62, 0.06, 1.4], "#c09058"),
                box([2.66, 1.65, 0], [0.04, 1.3, 0.05], "#d3a469", [0.9, 0, 0]),
              ]}
            />
          )}
          <Label position={[0, 4.85, 0]} center>
            <button
              className={"habitat-label " + (selected ? "selected" : "")}
              aria-pressed={selected}
              data-active={busy}
              data-stage={stage}
              data-hovered={hovered}
              data-current={current}
              data-prompt-count={promptCount}
              data-dome-scale={size.toFixed(3)}
              data-building-stage={features.stage}
              data-house-id={habitat.id}
              data-chat-thread={habitat.chatThreadId || undefined}
              data-features={Object.entries(features)
                .filter(
                  ([k, v]) =>
                    k !== "stage" && k !== "glassPanels" && v === true,
                )
                .map(([k]) => k)
                .join(",")}
              onClick={onSelect}
              title={habitat.members.map((m) => m.prompt).join(" · ")}
            >
              <strong>{habitat.name}</strong>
            </button>
          </Label>
        </group>
        <group position={[-3.15, 0, 2.15]}>
          <Pieces
            parts={[
              ...[-0.3, 0, 0.3].map((x) =>
                box([x, 0.16, 0], [0.24, 0.06, 0.9], "#b58c60"),
              ),
              ...[-0.34, 0.34].map((z) =>
                box([0, 0.07, z], [0.86, 0.11, 0.1], "#94704b"),
              ),
              ...[0, 1, 2, 3, 4].map((i) =>
                box(
                  [
                    ((i % 3) - 1) * 0.24 + (i > 2 ? 0.12 : 0),
                    0.27 + Math.floor(i / 3) * 0.15,
                    0,
                  ],
                  [0.22, 0.14, 0.5],
                  ["#c97a58", "#d98f69", "#b96d4d"][i % 3],
                ),
              ),
            ]}
          />
        </group>
        {Object.entries(bricks).map(([id, count], wi) => (
          <group key={id} position={[1.1 - wi * 0.35, 0.3, 1.75]}>
            <Pieces
              parts={Array.from({ length: Math.min(count, 12) }, (_, i) =>
                box(
                  [(i % 3) * 0.23, Math.floor(i / 3) * 0.15, 0],
                  [0.22, 0.14, 0.18],
                  i % 2 ? "#c97a58" : "#d98f69",
                ),
              )}
            />
          </group>
        ))}
      </group>
      {workers.map((w, i) => (
        <Person
          key={w.threadId || w.id}
          worker={w}
          siteScale={size}
          index={i}
          onClick={() => onWorker(w)}
          motion={motion}
          onPlacement={() =>
            setBricks((prev) => ({ ...prev, [w.id]: (prev[w.id] || 0) + 1 }))
          }
          placedBricks={bricks[w.id] || 0}
        />
      ))}
    </group>
  );
}

const shutterColours = [
  "#3f7f7c",
  "#b5553f",
  "#4d6fa3",
  "#7d679c",
  "#a8752f",
  "#4f7d55",
];

function ProjectDistrict({
  site,
  project,
  habitats,
  tasks,
  observed,
  selected,
  selectedHabitat,
  onSelect,
  onSelectHabitat,
  onWorker,
  motion,
}: {
  site: District;
  project: Project;
  habitats: Habitat[];
  tasks: Task[];
  observed: ObservedChat[];
  selected: boolean;
  selectedHabitat?: string;
  onSelect: () => void;
  onSelectHabitat: (id: string) => void;
  onWorker: (w: Worker) => void;
  motion: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const watched = currentObservedChat(observed.filter((c) => c.habitatId));
  const running = tasks.filter((t) => !terminal(t.status)).at(-1);
  const currentHabitat = running?.habitatId || watched?.habitatId;
  const villageExtent = useContext(VillageExtent);
  return (
    <group position={districtPosition(project.plot, villageExtent)}>
      <group
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {/* Invisible ground, so the whole district can be selected. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[site.radius, 48]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
        <VillageLandscape lamps={site.lamps} />
        <Label position={[0, 3.7, 0]} center>
          <button
            className={
              "plot-label district-label " + (selected ? "selected" : "")
            }
            onClick={onSelect}
            data-hovered={hovered}
          >
            <strong>{project.name}</strong>
          </button>
        </Label>
      </group>
      {habitats.filter(hasVillageSite).map((h) => {
        const own = tasks.filter((t) => t.habitatId === h.id);
        const seen = new Set<string>();
        const workers = [
          ...own.filter((t) => !terminal(t.status)).flatMap((t) => t.workers),
          ...observed.filter((c) => c.habitatId === h.id).map((c) => c.worker),
          ...own
            .filter((t) => terminal(t.status))
            .slice(-1)
            .flatMap((t) => t.workers),
        ].filter((w) => {
          if (!w.threadId || seen.has(w.threadId)) return false;
          seen.add(w.threadId);
          return true;
        });
        return (
          <HabitatHouse
            key={h.id}
            habitat={h}
            current={currentHabitat === h.id}
            workers={workers}
            ownedTasks={own}
            selected={selectedHabitat === h.id}
            onSelect={() => onSelectHabitat(h.id)}
            onWorker={onWorker}
            motion={motion}
          />
        );
      })}
    </group>
  );
}
/** On arrival the land grows outward from the square like a ripple. */
export function Opening({
  motion,
  world,
  ready,
}: {
  motion: boolean;
  world: World;
  ready: boolean;
}) {
  const reach = useRef(-1),
    began = useRef(false);
  useFrame((_, dt) => {
    if (!motion) {
      reach.current = 1e5;
      began.current = began.current || ready;
    } else if (reach.current < 0 || (ready && !began.current)) {
      reach.current = 0;
      began.current = ready;
      air.uBloomAt.value.set(world.districts[0].x, 0);
    } else if (reach.current < 1e5)
      reach.current += Math.min(dt, 0.05) * (7 + reach.current * 2.3);
    if (reach.current > 2600) reach.current = 1e5;
    air.uBloom.value = reach.current;
  }, -1);
  return null;
}
export type CameraCommand = {
  action: "left" | "right" | "in" | "out" | "top";
  id: number;
};
function Camera({
  focus,
  reset,
  command,
  pan,
  projects,
  habitats,
  focusHabitat,
  motion,
  world,
}: {
  motion: boolean;
  world: World;
  focus?: number;
  reset: number;
  command?: CameraCommand;
  pan: boolean;
  projects: Project[];
  habitats: Habitat[];
  focusHabitat?: string;
}) {
  const controls = useRef<any>(null),
    { camera, gl } = useThree();
  const villageExtent = useContext(VillageExtent);
  // A new view glides into place unless motion is reduced or you take over.
  const flight = useRef<{
    position: THREE.Vector3;
    target: THREE.Vector3;
    /** Glides per second; the opening shot takes its time. */
    rate: number;
    age: number;
  }>(undefined);
  const arrived = useRef(false),
    animate = useRef(motion);
  animate.current = motion;
  const travel = (position: THREE.Vector3, target: THREE.Vector3) => {
    const c = controls.current;
    if (animate.current && arrived.current && c) {
      flight.current = { position, target, rate: 4.5, age: 1 };
      return;
    }
    if (animate.current && !arrived.current && c && projects.length) {
      // First sight of the village: sweep in from high over the meadow.
      const from = new THREE.Spherical().setFromVector3(
        position.clone().sub(target),
      );
      from.radius *= 1.9;
      from.phi = Math.max(0.7, from.phi - 0.42);
      from.theta -= 0.8;
      camera.position.setFromSpherical(from).add(target);
      c.target.copy(target);
      c.update();
      flight.current = { position, target, rate: 2.1, age: 0 };
      arrived.current = true;
      return;
    }
    flight.current = undefined;
    camera.position.copy(position);
    c?.target.copy(target);
    c?.update();
    if (projects.length) arrived.current = true;
  };
  const keepInside = (target: THREE.Vector3) => {
    target.x = THREE.MathUtils.clamp(target.x, world.minX - 8, world.maxX + 8);
    target.z = THREE.MathUtils.clamp(
      target.z,
      -world.halfZ - 8,
      world.halfZ + 8,
    );
    return target;
  };
  useFrame((_, dt) => {
    const f = flight.current,
      c = controls.current;
    if (!f || !c) return;
    // Ease away gently, then settle.
    f.age += Math.min(dt, 0.05);
    const amount =
      1 - Math.exp(-f.rate * Math.min(1, f.age / 0.7) * Math.min(dt, 0.05));
    camera.position.lerp(f.position, amount);
    c.target.lerp(f.target, amount);
    if (camera.position.distanceTo(f.position) < 0.02) {
      camera.position.copy(f.position);
      c.target.copy(f.target);
      flight.current = undefined;
    }
    c.update();
  });

  const heldKeys = useRef(new Set<string>());
  useEffect(() => {
    const keys = heldKeys.current;
    const movement = new Set([
      "w",
      "a",
      "s",
      "d",
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
    ]);
    const clear = () => keys.clear();
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        target.closest?.(
          "input,textarea,select,[contenteditable=true],[role=textbox]",
        )
      )
        return;
      const surface = gl.domElement.closest("[data-camera-surface]");
      if (
        !surface ||
        (!surface.matches(":hover") &&
          !surface.contains(document.activeElement))
      )
        return;
      const key = e.key.toLowerCase();
      if (movement.has(key)) {
        e.preventDefault();
        keys.add(key);
      }
    };
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      clear();
    };
  }, [gl]);
  useFrame((_, dt) => {
    const c = controls.current,
      keys = heldKeys.current;
    if (!c || !keys.size) return;
    flight.current = undefined;
    const x =
      Number(keys.has("d") || keys.has("arrowright")) -
      Number(keys.has("a") || keys.has("arrowleft"));
    const z =
      Number(keys.has("w") || keys.has("arrowup")) -
      Number(keys.has("s") || keys.has("arrowdown"));
    const forward = c.target.clone().sub(camera.position);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(
      forward,
      new THREE.Vector3(0, 1, 0),
    );
    const offset = forward.multiplyScalar(z).add(right.multiplyScalar(x));
    if (!offset.lengthSq()) return;
    offset
      .normalize()
      .multiplyScalar(
        Math.min(dt, 0.05) *
          Math.max(4, camera.position.distanceTo(c.target) * 0.35),
      );
    const next = keepInside(c.target.clone().add(offset));
    offset.copy(next).sub(c.target);
    camera.position.add(offset);
    c.target.copy(next);
    c.update();
  });

  useEffect(() => {
    let target = new THREE.Vector3(
        projects.length
          ? districtPosition(projects[0].plot, villageExtent)[0]
          : 0,
        2.7,
        -1.6,
      ),
      span = 25,
      angle = 0.1;
    const dome = habitats.find((h) => h.id === focusHabitat),
      project = dome
        ? projects.find((p) => p.id === dome.projectId)
        : undefined;
    if (dome && project) {
      const origin = districtPosition(project.plot, villageExtent),
        local = habitatPosition(dome.plot);
      target.set(origin[0] + local[0], 1.3, local[2]);
      span = 11.5;
      // Stand in the square, a little to one side, to see the front door.
      angle = frontView(
        world.districts[projects.indexOf(project)],
        local[0],
        local[2],
      );
    } else if (focus !== undefined) {
      const origin = districtPosition(focus, villageExtent),
        group = habitats.filter(
          (h) => h.projectId === projects.find((p) => p.plot === focus)?.id,
        ),
        depth = districtDepth(Math.max(0, ...group.map((h) => h.plot)));
      target.set(origin[0], 2.7, -1.6);
      span = Math.max(25, depth * 0.78);
    }
    travel(
      target
        .clone()
        .add(
          new THREE.Vector3(
            Math.sin(angle) * span,
            span * 0.24,
            Math.cos(angle) * span,
          ),
        ),
      target,
    );
  }, [focus, reset, focusHabitat, projects.length, camera]);
  useEffect(() => {
    if (!command || !controls.current) return;
    // Repeated presses add up even while the camera is still moving.
    const from = flight.current ?? {
        position: camera.position,
        target: controls.current.target as THREE.Vector3,
      },
      target = from.target.clone(),
      spherical = new THREE.Spherical().setFromVector3(
        from.position.clone().sub(target),
      );
    if (command.action === "left") spherical.theta -= Math.PI / 8;
    if (command.action === "right") spherical.theta += Math.PI / 8;
    if (command.action === "in")
      spherical.radius = Math.max(6, spherical.radius * 0.8);
    if (command.action === "out")
      spherical.radius = Math.min(500, spherical.radius * 1.25);
    if (command.action === "top") spherical.phi = 0.15;
    travel(
      target.clone().add(new THREE.Vector3().setFromSpherical(spherical)),
      target,
    );
  }, [command, camera]);
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      mouseButtons={{
        LEFT: pan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: pan ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
      }}
      touches={{
        ONE: pan ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      minPolarAngle={0.1}
      maxPolarAngle={1.36}
      minDistance={6}
      maxDistance={500}
      zoomSpeed={0.7}
      panSpeed={0.8}
      rotateSpeed={0.55}
      enableDamping
      dampingFactor={0.12}
      onStart={() => {
        flight.current = undefined;
      }}
      onChange={() => {
        if (controls.current) keepInside(controls.current.target);
      }}
    />
  );
}
export class Boundary extends Component<
  { children: React.ReactNode; onFail: () => void; quiet?: boolean },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    if (this.state.failed && this.props.quiet) return null;
    return this.state.failed ? (
      <div className="scene-fallback">
        The 3D view is unavailable. Your projects and execution console are
        still accessible.
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function City({
  projects,
  tasks,
  selected,
  onSelect,
  onWorker,
  motion,
  simple,
  reset,
  focus,
  onFail,
  cameraCommand,
  pan,
  observedChats = [],
  habitats = [],
  selectedHabitat,
  focusHabitat,
  onSelectHabitat,
  mood = "day",
}: {
  mood?: Mood;
  projects: Project[];
  tasks: Task[];
  selected?: string;
  onSelect: (id: string) => void;
  onWorker: (w: Worker) => void;
  motion: boolean;
  simple: boolean;
  reset: number;
  focus?: number;
  onFail: () => void;
  cameraCommand?: CameraCommand;
  pan: boolean;
  observedChats?: ObservedChat[];
  habitats?: Habitat[];
  selectedHabitat?: string;
  focusHabitat?: string;
  onSelectHabitat: (id: string, projectId: string) => void;
}) {
  const labels = useRef<HTMLDivElement>(null!);
  const [warm, setWarm] = useState(false);
  const maxPlot = Math.max(0, ...habitats.map((h) => h.plot));
  const plan = projects.map((p) => ({
    plot: p.plot,
    houses: habitats
      .filter((h) => h.projectId === p.id && hasVillageSite(h))
      .map((h) => ({
        plot: h.plot,
        scale: domeScale(habitatPromptCount(h)),
      })),
  }));
  // Live updates arrive every few seconds; replant only when houses change.
  const planKey = JSON.stringify([plan, maxPlot]);
  const world = useMemo(() => buildWorld(plan, maxPlot), [planKey]);
  // Slower machines step down to fewer pixels and thinner grass.
  const [quality, setQuality] = useState(0);
  const detail = [
    { dpr: 1.75, grass: 1 },
    { dpr: 1.4, grass: 0.8 },
    { dpr: 1.2, grass: 0.6 },
    { dpr: 1, grass: 0.4 },
  ][quality];
  const simpleView = (
    <div className="simple-city">
      {projects.length ? (
        projects.map((p) => (
          <section key={p.id} className="simple-district">
            <button className="simple-building" onClick={() => onSelect(p.id)}>
              <span style={{ color: palette[p.plot % palette.length] }}>⌂</span>
              <strong>{p.name}</strong>
              <small>
                {
                  habitats.filter(
                    (h) => h.projectId === p.id && hasVillageSite(h),
                  ).length
                }{" "}
                habitats · {p.successes} verified tasks
              </small>
            </button>
            <div className="simple-habitats">
              {habitats
                .filter((h) => h.projectId === p.id)
                .map((h) => (
                  <button
                    key={h.id}
                    className="simple-habitat"
                    onClick={() => onSelectHabitat(h.id, p.id)}
                  >
                    <strong>⌂ {h.name}</strong>
                    <small>{h.members.length} assignments</small>
                  </button>
                ))}
            </div>
          </section>
        ))
      ) : (
        <div className="simple-empty">Your first project starts here.</div>
      )}
    </div>
  );
  return (
    <>
      {simple && simpleView}
      {!simple &&
        (observedChats.some((c) => c.habitatId) ||
          tasks.some((t) => !terminal(t.status) && t.habitatId)) && (
          <button
            className="find-crew"
            onClick={() => {
              const t = tasks
                  .filter((t) => !terminal(t.status) && t.habitatId)
                  .at(-1),
                c = currentObservedChat(
                  observedChats.filter((c) => c.habitatId),
                );
              const id = t?.habitatId || c?.habitatId,
                project = t?.projectId || c?.projectId;
              if (id && project) onSelectHabitat(id, project);
            }}
          >
            <Icon name="target" size={15} /> Find current crew
          </button>
        )}
      <VillageExtent.Provider value={maxPlot}>
        <LabelPortal.Provider value={labels}>
          <div
            data-camera-surface
            tabIndex={0}
            role="region"
            aria-label="3D village. Move with WASD or arrow keys."
            style={{
              display: simple ? "none" : "block",
              height: "100%",
              position: "relative",
            }}
          >
            <Boundary onFail={onFail}>
              <Suspense fallback={<Preparing />}>
                <Canvas
                  frameloop={simple || !warm ? "never" : "always"}
                  shadows
                  dpr={[1, detail.dpr]}
                  camera={{
                    position: [2, 9, 21],
                    fov: 44,
                    near: 0.5,
                    far: 3200,
                  }}
                  gl={{
                    antialias: true,
                    toneMapping: THREE.ACESFilmicToneMapping,
                    toneMappingExposure: 1.12,
                  }}
                  onCreated={({ gl }) => {
                    gl.shadowMap.type = THREE.PCFSoftShadowMap;
                  }}
                >
                  <Warmup onReady={() => setWarm(true)} />
                  <PerformanceMonitor
                    bounds={(hz) => (hz > 100 ? [60, 100] : [50, 60])}
                    onDecline={() => setQuality((q) => Math.min(3, q + 1))}
                  />
                  <Opening
                    motion={motion}
                    world={world}
                    ready={projects.length > 0}
                  />
                  <Sky />
                  <Lighting mood={mood} motion={motion} world={world} />
                  <group>
                    <Land world={world} density={detail.grass} />
                    <River world={world} />
                    <Landmarks world={world} motion={motion} />
                    <Wildlife world={world} />
                    <Critters world={world} motion={motion} />
                    <Puffs />
                    <Touch world={world} motion={motion} />
                    {projects.length === 0 && (
                      <VillageLandscape lamps={world.districts[0].lamps} />
                    )}
                    {projects.map((project, i) => (
                      <ProjectDistrict
                        key={project.id}
                        site={world.districts[i]}
                        project={project}
                        habitats={habitats.filter(
                          (h) => h.projectId === project.id,
                        )}
                        tasks={tasks.filter((t) => t.projectId === project.id)}
                        observed={observedChats.filter(
                          (c) => c.projectId === project.id,
                        )}
                        selected={selected === project.id}
                        selectedHabitat={selectedHabitat}
                        onSelect={() => onSelect(project.id)}
                        onSelectHabitat={(id) =>
                          onSelectHabitat(id, project.id)
                        }
                        onWorker={onWorker}
                        motion={motion}
                      />
                    ))}
                  </group>
                  <Camera
                    focus={focus}
                    reset={reset}
                    command={cameraCommand}
                    pan={pan}
                    projects={projects}
                    habitats={habitats}
                    focusHabitat={focusHabitat}
                    motion={motion}
                    world={world}
                  />
                </Canvas>
              </Suspense>
            </Boundary>
            {!warm && <Preparing />}
            <div className="city-labels" data-ready={warm} ref={labels} />
          </div>
        </LabelPortal.Provider>
      </VillageExtent.Provider>
    </>
  );
}
