import type { CSSProperties } from "react";
import type { Habitat, ObservedChat, Task } from "../shared/domain";
import { domeScale, habitatPromptCount } from "../shared/habitatGrowth";
import { count, doorColour, houseStatus, wallColour } from "./houses";

/** Galaxi's mark: one cottage, one colour, with the door left open. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M16 3.2h3v4.500l3.300 2.800a1.200 1.200 0 0 1-1.550 1.830L20 11.700V20.500a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V11.700l-.750.630A1.200 1.200 0 0 1 1.700 10.500l9.400-7.950a1.400 1.400 0 0 1 1.800 0L16 5.170V3.200ZM9.300 21.500h5.400v-5.300a2.700 2.700 0 0 0-5.400 0v5.300Z"
      />
    </svg>
  );
}

/**
 * A house as it stands in the village: the same door, the same side for its
 * chimney, and a light in the window while someone is working there.
 */
export function HouseMark({
  plot,
  lit = false,
  size = 22,
}: {
  plot: number;
  lit?: boolean;
  size?: number;
}) {
  const left = plot % 2 === 1;
  return (
    <svg
      className="house-mark"
      data-lit={lit}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        d={left ? "M5 3h3.200v8H5z" : "M15.800 3H19v8h-3.200z"}
        fill="#8d8371"
      />
      <path
        d="M3.500 11 12 4.500l8.500 6.500V22.500h-17z"
        fill={wallColour(plot)}
        stroke="#6f4e37"
        strokeWidth="1"
      />
      <path
        d="M1.300 11.800 12 3.200l10.700 8.600"
        fill="none"
        stroke="#ab5439"
        strokeWidth="2.400"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M12.500 22v-6.200a2.900 2.900 0 0 1 5.800 0V22z"
        fill={doorColour(plot)}
      />
      <path className="pane" d="M5.500 13.500h4.600v4.700H5.500z" />
    </svg>
  );
}

/** The same house drawn large enough to show its woodwork. */
function HouseFront({ plot, lit }: { plot: number; lit: boolean }) {
  const door = doorColour(plot),
    chimney = plot % 2 === 1 ? 20 : 66;
  const pane = (x: number) => (
    <g key={x}>
      <path d={`M${x - 5} 56h4v16h-4zM${x + 13} 56h4v16h-4z`} fill={door} />
      <path className="pane" d={`M${x} 56h12v16H${x}z`} />
      <path
        d={`M${x} 64h12M${x + 6} 56v16`}
        stroke="#f4ead7"
        strokeWidth="1.300"
      />
      <path d={`M${x - 2} 73h16v4H${x - 2}z`} fill="#6f4e37" />
      <path
        d={`M${x} 73.500h.1M${x + 4} 72.500h.1M${x + 8} 73.500h.1M${x + 12} 72.500h.1`}
        stroke="#5f8a4a"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </g>
  );
  return (
    <svg viewBox="0 0 96 100" data-lit={lit} aria-hidden="true">
      <path d={`M${chimney} 14h10v26h-10z`} fill="#a59883" />
      <path d={`M${chimney - 1.5} 12h13v4h-13z`} fill="#8b7e6a" />
      <path d={`M${chimney + 2.5} 7h5v5h-5z`} fill="#b25a3e" />
      <path d="M12 46 48 17l36 29v52H12z" fill={wallColour(plot)} />
      <path
        d="M12 50h72M48 20v30M48 34 30 50M48 34l18 16M13.500 50v40M82.500 50v40"
        stroke="#6f4e37"
        strokeWidth="3"
        fill="none"
      />
      <circle cx="48" cy="36" r="5.500" fill="#f4ead7" />
      <circle className="pane" cx="48" cy="36" r="3.800" />
      <path d="M12 88h72v10H12z" fill="#b5a78f" />
      <path
        d="M12 93h72M24 88v5M40 93v5M62 88v5M76 93v5M30 93v5M18 93v5"
        stroke="#968973"
        strokeWidth="1"
      />
      <path d="M38 98V70a10 10 0 0 1 20 0v28z" fill="#c9bba0" />
      <path d="M40.500 98V70.500a7.500 7.500 0 0 1 15 0V98z" fill={door} />
      <path
        d="M45.500 64.500V98M50.500 64.500V98"
        stroke="#00000030"
        strokeWidth="1"
      />
      <circle cx="53" cy="82" r="1.300" fill="#e6bd6d" />
      {[21, 63].map(pane)}
      <path
        d="M4 50.500 48 14.500l44 36"
        fill="none"
        stroke="#9c4a32"
        strokeWidth="8.500"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M4 49.300 48 13.300l44 36"
        fill="none"
        stroke="#c0694a"
        strokeWidth="6"
        strokeLinejoin="round"
        strokeDasharray="5.200 1"
      />
      {lit && <path d="M38 98h20l5 2H33z" fill="#ffc85766" />}
    </svg>
  );
}

/** Every house in a project, side by side at its true relative size. */
export function Street({
  habitats,
  tasks,
  chats,
  selected,
  onSelect,
}: {
  habitats: Habitat[];
  tasks: Task[];
  chats: ObservedChat[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="street" role="group" aria-label="Houses by size">
      {habitats.map((h) => {
        const prompts = habitatPromptCount(h),
          { lit, label } = houseStatus(h, tasks, chats);
        return (
          <button
            key={h.id}
            type="button"
            aria-pressed={h.id === selected}
            aria-label={`Open ${h.name}`}
            title={`${h.name}, ${count(prompts, "prompt")}${label ? `, ${label.toLowerCase()}` : ""}`}
            style={{ "--size": domeScale(prompts) } as CSSProperties}
            onClick={() => onSelect(h.id)}
          >
            <HouseFront plot={h.plot} lit={lit} />
          </button>
        );
      })}
    </div>
  );
}
