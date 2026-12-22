import type { CSSProperties } from "react";
const paths = {
  city: "M3 21V9l6-3v15M9 21V3h7v18M16 21V11h5v10M6 11v2m0 3v2m6-12v2m0 3v2m0 3v2m7-4v2M2 21h20",
  map: "m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16",
  plus: "M12 5v14M5 12h14",
  search: "m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18",
  check: "m5 12 4 4L19 6",
  workers:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  close: "m6 6 12 12M6 18 18 6",
  folder:
    "M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z",
  expand: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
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
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={paths[name]} />
    </svg>
  );
}
