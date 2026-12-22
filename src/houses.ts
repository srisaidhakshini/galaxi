import {
  terminal,
  type Habitat,
  type ObservedChat,
  type Task,
} from "../shared/domain";

/** Door and shutter paint, by plot. The village and the page share it. */
export const doorColours = [
  "#3f7f7c",
  "#b5553f",
  "#4d6fa3",
  "#7d679c",
  "#a8752f",
  "#4f7d55",
];
/** Limewash on the walls, by plot. */
export const wallColours = ["#f6e6c8", "#f3ead6", "#f2d3b8", "#e6ead2"];
export const doorColour = (plot: number) =>
  doorColours[plot % doorColours.length];
export const wallColour = (plot: number) =>
  wallColours[plot % wallColours.length];

const WORKING = [
  "editing",
  "checking",
  "running commands",
  "inspecting",
  "planning",
];
export const working = (status?: string) => WORKING.includes(status || "");

const chatOf = (house: Habitat, chats: ObservedChat[] = []) =>
  chats.find(
    (c) =>
      c.habitatId === house.id ||
      (!!house.chatThreadId && c.threadId === house.chatThreadId),
  );

/** What is happening in a house, in a word or two. Quiet houses say nothing. */
export function houseStatus(
  house: Habitat,
  tasks: Task[] = [],
  chats: ObservedChat[] = [],
): { lit: boolean; label: string; urgent?: boolean } {
  const task = tasks.find(
    (t) => t.habitatId === house.id && !terminal(t.status),
  );
  if (task)
    return task.status === "waiting"
      ? { lit: true, label: "Needs you", urgent: true }
      : { lit: true, label: sentence(task.status) };
  const chat = chatOf(house, chats);
  if (!chat) return { lit: false, label: "" };
  if (!chat.connected) return { lit: false, label: "Disconnected" };
  return working(chat.worker.status)
    ? { lit: true, label: short(chat.worker.status) }
    : { lit: false, label: "" };
}

const short = (status: string) =>
  status === "running commands" ? "Running" : sentence(status);
export const sentence = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);
export const count = (n: number, one: string, many = one + "s") =>
  `${n} ${n === 1 ? one : many}`;

/** "8:12 pm" today, "Yesterday, 8:12 pm", then "16 Nov, 6:33 pm". */
export function when(iso: string, now = new Date()) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const time = at.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  const day = (d: Date) => new Date(d).setHours(0, 0, 0, 0);
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days === 0) return time;
  if (days === 1) return `Yesterday, ${time}`;
  return `${at.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    ...(at.getFullYear() === now.getFullYear()
      ? {}
      : { year: "numeric" as const }),
  })}, ${time}`;
}
