import type { CSSProperties } from "react";
const paths = {
  map: "m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16",
  plus: "M12 5v14M5 12h14",
  search: "m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  check: "m5 12 4 4L19 6",
  alert: "M12 7v6m0 4v.010M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  file: "M14 3H6v18h12V7l-4-4Zm0 0v4h4",
  hammer:
    "m14.500 9.500-9 9a2.100 2.100 0 0 0 0 0l-1.500-1.500 9-9M12 6l3-3 6 6-3 3-6-6Z",
  link: "M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1m2 3.700a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010",
  note: "M4 5h16v12H9l-5 4V5Z",
  plan: "M9 6h11M9 12h11M9 18h11M4 6l1 1 1.500-2M4 12l1 1 1.500-2M4 18l1 1 1.500-2",
  terminal: "m5 7 5 5-5 5m7 0h7",
  tool: "M12 3v5m0 8v5M3 12h5m8 0h5M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  world:
    "m12 3 8 4.500v9L12 21l-8-4.500v-9L12 3Zm0 9 8-4.500M12 12v9m0-9L4 7.500",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  close: "m6 6 12 12M6 18 18 6",
  refresh:
    "M20 7v5h-5M4 17v-5h5m-4-4a8 8 0 0 1 13-3l2 2M4 17l2 2a8 8 0 0 0 13-3",
  dawn: "M12 3v5m-3-2 3-3 3 3M4.5 11.5 6 13m13.5-1.5L18 13M2 18h3m14 0h3M8 18a4 4 0 0 1 8 0M5 22h14",
  day: "M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  dusk: "M12 8V3m-3 2 3 3 3-3M4.5 11.5 6 13m13.5-1.5L18 13M2 18h3m14 0h3M8 18a4 4 0 0 1 8 0M5 22h14",
  night: "M20.5 14A8.5 8.5 0 1 1 10 3.5a7 7 0 0 0 10.5 10.5Z",
  move: "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3",
  orbit: "M20.5 8.5C19 5 15.800 3 12 3a9 9 0 1 0 9 9M21 3v6h-6",
  turnLeft: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  turnRight: "m15 14 5-5-5-5m5 5H10a6 6 0 0 0 0 12h3",
  minus: "M5 12h14",
  top: "M4 4h16v16H4V4Zm0 5.300h16M4 14.700h16M9.300 4v16m5.400-16v16",
  home: "m3 11 9-8 9 8M5.500 9v12h13V9M10 21v-6h4v6",
  target:
    "M12 2v4m0 12v4M2 12h4m12 0h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-5 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
} as const;
export function Icon({
  name,
  size = 18,
  style,
}: {
  name: keyof typeof paths;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={paths[name]} />
    </svg>
  );
}
