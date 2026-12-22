import { useEffect, useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { bake, box, type Part } from "./scene/bake";
import { seeded, type District } from "./scene/layout";
import { Spray, Water } from "./scene/Life";
import { mats } from "./scene/materials";

const flat = new THREE.PlaneGeometry();

export const siteColours = [
  "#e77f62",
  "#45aeb1",
  "#7292d5",
  "#b391d1",
  "#e4af4d",
  "#71a78a",
];
function Block({
  position,
  scale,
  colour,
}: {
  position: [number, number, number];
  scale: [number, number, number];
  colour: string;
}) {
  return (
    <RoundedBox
      position={position}
      args={scale}
      radius={Math.min(...scale) * 0.15}
      smoothness={3}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial color={colour} roughness={0.7} />
    </RoundedBox>
  );
}
const IRON = "#2f4a4b";

function furniture(lamps: District["lamps"]) {
  const lathe = (points: [number, number][]) =>
    new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    );
  const stone = bake(
    [
      {
        geo: lathe([
          [2.2, -0.05],
          [2.2, 0.1],
          [2.08, 0.14],
          [2.05, 0.4],
          [2.18, 0.46],
          [2.2, 0.56],
          [2.12, 0.62],
          [1.88, 0.62],
          [1.82, 0.56],
          [1.82, 0.1],
        ]),
        color: "#d3c5aa",
      },
      {
        geo: lathe([
          [0.52, 0.1],
          [0.5, 0.36],
          [0.3, 0.46],
          [0.2, 0.62],
          [0.18, 1.0],
          [0.26, 1.12],
          [0.34, 1.2],
          [0.78, 1.42],
          [0.86, 1.5],
          [0.84, 1.56],
          [0.76, 1.53],
          [0.4, 1.4],
          [0.12, 1.36],
        ]),
        color: "#dccfb6",
      },
      {
        geo: lathe([
          [0.13, 1.34],
          [0.09, 1.5],
          [0.13, 1.6],
          [0.1, 1.7],
          [0.0, 1.76],
        ]),
        color: "#dccfb6",
      },
    ],
    { density: 0.55, shade: (p) => 0.74 + Math.min(1, Math.max(0, p.y)) * 0.3 },
  );

  const wood: Part[] = [],
    iron: Part[] = [],
    plain: Part[] = [];
  // Two benches face the water.
  for (const side of [-1, 1]) {
    const seat = new THREE.Matrix4()
      .makeTranslation(side * 3.75, 0, 0)
      .multiply(new THREE.Matrix4().makeRotationY(-side * (Math.PI / 2)));
    const put = (list: Part[], part: Part) => {
      const g = part.geo.clone();
      if (part.turn) g.rotateX(part.turn[0]);
      g.translate(...part.at!).applyMatrix4(seat);
      list.push({ geo: g, color: part.color });
    };
    for (let i = 0; i < 4; i++)
      put(
        wood,
        box(
          [0, 0.53, -0.2 + i * 0.145],
          [1.9, 0.06, 0.12],
          i % 2 ? "#b98a5d" : "#a97a50",
        ),
      );
    for (let i = 0; i < 3; i++)
      put(
        wood,
        box(
          [0, 0.78 + i * 0.17, -0.31 - i * 0.03],
          [1.9, 0.12, 0.05],
          i % 2 ? "#b98a5d" : "#a97a50",
          [-0.16, 0, 0],
        ),
      );
    for (const x of [-0.76, 0.76]) {
      put(iron, box([x, 0.27, 0.2], [0.06, 0.54, 0.06], IRON));
      put(iron, box([x, 0.62, -0.31], [0.06, 1.24, 0.06], IRON, [-0.1, 0, 0]));
      put(iron, box([x, 0.76, 0], [0.06, 0.05, 0.6], IRON));
    }
  }
  // Raised flower beds.
  const greens: Part[] = [],
    card = new THREE.PlaneGeometry(0.42, 0.42),
    random = seeded(29);
  for (const [z, colours] of [
    [-3.8, ["#ef8a9c", "#ffd7dc", "#e4647f"]],
    [3.8, ["#f7bf4f", "#ffe7a0", "#f2944a"]],
  ] as [number, string[]][]) {
    for (const edge of [-0.36, 0.36])
      wood.push(box([0, 0.19, z + edge], [1.95, 0.38, 0.08], "#96704e"));
    for (const end of [-0.94, 0.94])
      wood.push(box([end, 0.19, z], [0.08, 0.4, 0.78], "#87633f"));
    plain.push(box([0, 0.28, z], [1.84, 0.1, 0.68], "#4d382a"));
    for (let i = 0; i < 150; i++) {
      const bloom = i > 70;
      greens.push({
        geo: card,
        scale: bloom ? 0.42 : 0.85,
        at: [
          (random() - 0.5) * 1.75,
          0.4 + random() * 0.16 + (bloom ? 0.12 : 0),
          z + (random() - 0.5) * 0.58,
        ],
        turn: [-0.2 - random() * 0.9, random() * 6, random() * 6],
        color: bloom
          ? colours[i % 3]
          : ["#5d8a45", "#75a050", "#4c7a40"][i % 3],
      });
    }
  }
  // Lamps, with strings of bulbs swagged between them.
  const bulbs: THREE.Vector3[] = [],
    heads: THREE.Vector3[] = [];
  const posts = lamps.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const glow: Part[] = [],
    flags: Part[] = [];
  const pennant = new THREE.PlaneGeometry(0.3, 0.36, 4, 5).translate(
    0,
    -0.18,
    0,
  );
  {
    const p = pennant.getAttribute("position");
    for (let i = 0; i < p.count; i++)
      p.setX(i, p.getX(i) * (1 + p.getY(i) / 0.37));
  }
  posts.forEach((p, i) => {
    iron.push(
      {
        geo: new THREE.CylinderGeometry(0.13, 0.19, 0.3, 10),
        at: [p.x, 0.12, p.z],
        color: IRON,
      },
      {
        geo: new THREE.CylinderGeometry(0.04, 0.06, 2.75, 10),
        at: [p.x, 1.5, p.z],
        color: IRON,
      },
      {
        geo: new THREE.TorusGeometry(0.07, 0.022, 6, 14).rotateX(Math.PI / 2),
        at: [p.x, 2.2, p.z],
        color: "#c79a55",
      },
      {
        geo: new THREE.CylinderGeometry(0.15, 0.09, 0.07, 8),
        at: [p.x, 2.88, p.z],
        color: IRON,
      },
      {
        geo: new THREE.ConeGeometry(0.25, 0.2, 8),
        at: [p.x, 3.32, p.z],
        color: IRON,
      },
      {
        geo: new THREE.SphereGeometry(0.04, 8, 6),
        at: [p.x, 3.45, p.z],
        color: "#c79a55",
      },
    );
    glow.push({
      geo: new THREE.CylinderGeometry(0.17, 0.12, 0.33, 8),
      at: [p.x, 3.07, p.z],
      color: "#ffffff",
    });
    heads.push(new THREE.Vector3(p.x, 3.07, p.z));
    const next = posts[(i + 1) % posts.length],
      line = Array.from({ length: 21 }, (_, k) => {
        const t = k / 20,
          at = p.clone().lerp(next, t);
        // Bow the string outward so it clears the fountain.
        const push = 1 + 0.12 * Math.sin(t * Math.PI);
        return new THREE.Vector3(
          at.x * push,
          3.2 - Math.sin(t * Math.PI) * 0.62,
          at.z * push,
        );
      });
    iron.push({
      geo: new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(line),
        24,
        0.012,
        4,
      ),
      color: "#3b3a36",
    });
    // Pennants hang between the bulbs.
    for (let k = 1; k < 20; k += 2) {
      const [a, b] = [line[k - 1], line[k + 1]];
      flags.push({
        geo: pennant,
        at: line[k].toArray() as [number, number, number],
        turn: [0, -Math.atan2(b.z - a.z, b.x - a.x), 0],
        color: ["#e8705a", "#f5c04e", "#4fa3a5", "#fff3dc", "#8f7cc9"][
          ((k - 1) / 2 + i) % 5
        ],
      });
    }
    for (let k = 2; k < 20; k += 2) {
      bulbs.push(line[k]);
      glow.push({
        geo: new THREE.SphereGeometry(0.062, 8, 6),
        at: [line[k].x, line[k].y - 0.08, line[k].z],
        color: "#ffffff",
      });
    }
  });
  const result = {
    stone,
    wood: bake(wood, {
      density: 0.9,
      shade: (p) => 0.78 + Math.min(p.y, 0.8) * 0.28,
    }),
    iron: bake(iron),
    soil: bake(plain),
    plants: bake(greens, { keepUv: true }),
    glow: bake(glow),
    flags: bake(flags, { keepUv: true }),
    heads,
  };
  card.dispose();
  return result;
}

/** The shared square: a tiered fountain, benches, planting and lamplight. */
export function VillageLandscape({ lamps }: { lamps: District["lamps"] }) {
  const built = useMemo(() => furniture(lamps), [lamps]);
  useEffect(
    () => () => {
      for (const part of Object.values(built))
        if (part instanceof THREE.BufferGeometry) part.dispose();
    },
    [built],
  );
  return (
    <group dispose={null}>
      <mesh
        geometry={built.stone}
        material={mats.slab()}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={built.wood}
        material={mats.timber()}
        castShadow
        receiveShadow
      />
      <mesh geometry={built.iron} material={mats.metal()} castShadow />
      <mesh geometry={built.soil} material={mats.paint()} receiveShadow />
      <mesh geometry={built.plants} material={mats.leaf()} receiveShadow />
      <mesh geometry={built.glow} material={mats.bulb()} />
      <mesh geometry={built.flags} material={mats.cloth()} castShadow />
      <Water radius={1.84} y={0.47} />
      <Water radius={0.8} y={1.49} />
      <Spray />
      {built.heads.map((at, i) => (
        <group key={i}>
          <sprite
            position={at}
            scale={2.9}
            material={mats.halo()}
            raycast={() => null}
          />
          <mesh
            position={[at.x, 0.075, at.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={5.5}
            geometry={flat}
            material={mats.pool()}
            raycast={() => null}
          />
        </group>
      ))}
    </group>
  );
}

export function HabitatDetails({
  stage,
  colour,
  busy,
}: {
  stage: number;
  colour: string;
  busy: boolean;
}) {
  return (
    <group>
      {stage >= 1 && (
        <>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
            <torusGeometry args={[2.29, 0.07, 6, 48]} />
            <meshStandardMaterial
              color={colour}
              roughness={0.45}
              metalness={0.3}
            />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <mesh
              key={i}
              position={[
                Math.sin((i * Math.PI) / 4) * 2.3,
                0.16,
                Math.cos((i * Math.PI) / 4) * 2.3,
              ]}
            >
              <cylinderGeometry args={[0.05, 0.05, 0.1, 6]} />
              <meshStandardMaterial
                color="#556c75"
                metalness={0.7}
                roughness={0.35}
              />
            </mesh>
          ))}
        </>
      )}
      {stage >= 4 && (
        <>
          <Block
            position={[-0.48, 0.66, 2.14]}
            scale={[0.08, 1.2, 0.1]}
            colour={colour}
          />
          <Block
            position={[0.48, 0.66, 2.14]}
            scale={[0.08, 1.2, 0.1]}
            colour={colour}
          />
          <Block
            position={[0, 1.28, 2.14]}
            scale={[1.04, 0.08, 0.15]}
            colour={colour}
          />
          <Block
            position={[0.21, 0.65, 2.25]}
            scale={[0.04, 0.2, 0.05]}
            colour="#e4d5b2"
          />
          <Block
            position={[0, 0.08, 2.5]}
            scale={[1.2, 0.15, 0.5]}
            colour="#c6c5b5"
          />
          <Block
            position={[0, 0.045, 2.8]}
            scale={[1.45, 0.08, 0.4]}
            colour="#d7d1bc"
          />
        </>
      )}
      {stage >= 5 && (
        <>
          <group position={[-1.45, 0.5, -1.25]} rotation={[-0.35, 0, 0]}>
            <Block
              position={[0, 0, 0]}
              scale={[0.9, 0.06, 0.8]}
              colour="#365b80"
            />
            {[-0.3, 0, 0.3].map((x) => (
              <Block
                key={x}
                position={[x, 0.04, 0]}
                scale={[0.02, 0.02, 0.78]}
                colour="#87bdd5"
              />
            ))}
          </group>
          <mesh position={[1.65, 0.46, -0.9]} castShadow>
            <cylinderGeometry args={[0.25, 0.25, 0.7, 12]} />
            <meshStandardMaterial
              color={colour}
              roughness={0.4}
              metalness={0.3}
            />
          </mesh>
          {[-1, 1].map((x) => (
            <group key={x} position={[x * 1.1, 0, 2.25]}>
              <mesh position={[0, 0.17, 0]}>
                <cylinderGeometry args={[0.24, 0.18, 0.34, 8]} />
                <meshStandardMaterial color={colour} />
              </mesh>
              <mesh position={[0, 0.48, 0]}>
                <icosahedronGeometry args={[0.31, 1]} />
                <meshStandardMaterial color="#69a17b" />
              </mesh>
            </group>
          ))}
        </>
      )}
      {busy && stage < 5 && (
        <>
          {[-1, 1].map((x) => (
            <group key={x} position={[x * 2.7, 0, 0.6]}>
              <Block
                position={[0, 0.03, 0]}
                scale={[0.34, 0.06, 0.34]}
                colour="#444e54"
              />
              <mesh position={[0, 0.25, 0]}>
                <coneGeometry args={[0.13, 0.45, 8]} />
                <meshStandardMaterial color="#ee9350" />
              </mesh>
              <mesh position={[0, 0.29, 0]}>
                <cylinderGeometry args={[0.075, 0.09, 0.09, 8]} />
                <meshStandardMaterial color="#fff4dc" />
              </mesh>
            </group>
          ))}
          <group position={[-2.8, 0, 3.1]} rotation={[0, 0.5, 0]}>
            <Block
              position={[0, 0.38, 0]}
              scale={[0.65, 0.22, 0.85]}
              colour={colour}
            />
            <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.22, 0.53]}>
              <torusGeometry args={[0.2, 0.055, 6, 12]} />
              <meshStandardMaterial color="#414d53" />
            </mesh>
            {[-0.24, 0.24].map((x) => (
              <Block
                key={x}
                position={[x, 0.3, -0.65]}
                scale={[0.045, 0.05, 0.6]}
                colour="#637b81"
              />
            ))}
          </group>
        </>
      )}
    </group>
  );
}

export function DomeFurnishings({
  features,
  colour,
}: {
  features: ReturnType<
    typeof import("../shared/habitatGrowth").habitatFeatures
  >;
  colour: string;
}) {
  return (
    <group>
      {features.windows &&
        [-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 1.88, 0.95, 0.45]}
            rotation={[0, side * 1.3, 0]}
          >
            <mesh>
              <torusGeometry args={[0.34, 0.055, 8, 24]} />
              <meshStandardMaterial
                color={colour}
                metalness={0.4}
                roughness={0.4}
              />
            </mesh>
            <mesh>
              <circleGeometry args={[0.32, 24]} />
              <meshStandardMaterial
                color="#99dbeb"
                transparent
                opacity={0.45}
                side={THREE.DoubleSide}
              />
            </mesh>
            <Block
              position={[0, 0, 0.02]}
              scale={[0.035, 0.64, 0.025]}
              colour="#e3e9de"
            />
            <Block
              position={[0, 0, 0.02]}
              scale={[0.64, 0.035, 0.025]}
              colour="#e3e9de"
            />
          </group>
        ))}
      {features.table && (
        <group position={[0, 0, -0.25]}>
          <Block
            position={[0, 0.73, 0]}
            scale={[1.25, 0.09, 0.75]}
            colour="#c59365"
          />
          {[-0.5, 0.5].flatMap((x) =>
            [-0.24, 0.24].map((z) => (
              <Block
                key={x + "," + z}
                position={[x, 0.45, z]}
                scale={[0.065, 0.55, 0.065]}
                colour="#677d82"
              />
            )),
          )}
        </group>
      )}
      {features.chairs &&
        [-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 0.85, 0, -0.25]}
            rotation={[0, (-side * Math.PI) / 2, 0]}
          >
            <Block
              position={[0, 0.48, 0]}
              scale={[0.42, 0.08, 0.43]}
              colour={colour}
            />
            <Block
              position={[0, 0.72, -0.18]}
              scale={[0.42, 0.45, 0.06]}
              colour={colour}
            />
            {[-0.15, 0.15].flatMap((x) =>
              [-0.14, 0.14].map((z) => (
                <Block
                  key={x + "," + z}
                  position={[x, 0.31, z]}
                  scale={[0.04, 0.3, 0.04]}
                  colour="#627780"
                />
              )),
            )}
          </group>
        ))}
      {features.workstation && (
        <group position={[0, 0.8, -0.35]}>
          <Block
            position={[0, 0.26, -0.13]}
            scale={[0.53, 0.35, 0.055]}
            colour="#354d5e"
          />
          <Block
            position={[0, 0.26, -0.095]}
            scale={[0.46, 0.28, 0.012]}
            colour="#79c7d2"
          />
          <Block
            position={[0, 0.08, -0.13]}
            scale={[0.045, 0.17, 0.05]}
            colour="#677d82"
          />
          <Block
            position={[0, 0.015, 0.12]}
            scale={[0.4, 0.025, 0.14]}
            colour="#526779"
          />
        </group>
      )}
      {features.lights && (
        <>
          <mesh position={[0, 1.85, -0.4]}>
            <sphereGeometry args={[0.12, 10, 8]} />
            <meshStandardMaterial
              color="#ffedbd"
              emissive="#ffe7a9"
              emissiveIntensity={1}
            />
          </mesh>
          <Block
            position={[0, 2, -0.4]}
            scale={[0.025, 0.25, 0.025]}
            colour="#c8d3c9"
          />
        </>
      )}
      {features.shelving && (
        <group position={[0, 0, -1.5]}>
          {[-0.6, 0.6].map((x) => (
            <Block
              key={x}
              position={[x, 0.77, 0]}
              scale={[0.055, 1.1, 0.32]}
              colour="#69818a"
            />
          ))}
          {[0.3, 0.65, 1].map((y, i) => (
            <group key={y}>
              <Block
                position={[0, y, 0]}
                scale={[1.25, 0.055, 0.35]}
                colour="#c5a277"
              />
              <Block
                position={[-0.25, y + 0.13, 0]}
                scale={[0.35, 0.2, 0.23]}
                colour={i % 2 ? colour : "#d9cba9"}
              />
            </group>
          ))}
        </group>
      )}
    </group>
  );
}
