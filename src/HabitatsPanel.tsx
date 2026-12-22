import { DOME_MAX_PROMPTS, habitatPromptCount } from "../shared/habitatGrowth";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Habitat, Task, ObservedChat } from "../shared/domain";
import { HouseMark, Street } from "./House";
import { count, houseStatus } from "./houses";
export function HabitatsPanel({
  readOnly = false,
  projectId,
  habitats,
  tasks,
  chats,
  selected,
  onSelect,
  send,
  onOpenTask,
}: {
  readOnly?: boolean;
  projectId: string;
  habitats: Habitat[];
  tasks: Task[];
  chats: ObservedChat[];
  selected?: string;
  onSelect: (id: string) => void;
  send: (path: string, body: unknown) => Promise<any>;
  onOpenTask?: (id: string) => void;
}) {
  const [name, setName] = useState(""),
    [rename, setRename] = useState("");
  const active = habitats.find((h) => h.id === selected);
  useEffect(() => setRename(active?.name || ""), [active?.id, active?.name]);
  const view = useRef<HTMLDivElement>(null);
  // Start at the street, wherever the last tab was scrolled to.
  useLayoutEffect(() => {
    view.current?.closest(".panel-content")?.scrollTo(0, 0);
  }, []);
  return (
    <div className="habitats-panel" ref={view}>
      {!!habitats.length && (
        <Street
          habitats={habitats}
          tasks={tasks}
          chats={chats}
          selected={selected}
          onSelect={onSelect}
        />
      )}
      <p className="muted street-note">
        One house per chat. It grows with every prompt, up to {DOME_MAX_PROMPTS}
        .
      </p>
      <div className="habitat-list">
        {habitats.map((h) => {
          const status = houseStatus(h, tasks, chats);
          return (
            <button
              className="habitat-card"
              aria-current={selected === h.id || undefined}
              key={h.id}
              onClick={() => onSelect(h.id)}
            >
              <HouseMark plot={h.plot} lit={status.lit} />
              <strong>{h.name}</strong>
              {status.label && (
                <small data-urgent={status.urgent}>{status.label}</small>
              )}
              <small className="prompts">
                {count(habitatPromptCount(h), "prompt")}
              </small>
            </button>
          );
        })}
      </div>
      {!readOnly && (
        <form
          className="new-habitat"
          onSubmit={async (e) => {
            e.preventDefault();
            const h = await send("/habitats", { projectId, name });
            if (h) {
              setName("");
              onSelect(h.id);
            }
          }}
        >
          <input
            aria-label="New habitat name"
            placeholder="Name a house for your next task"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={!name.trim()}>Add house</button>
        </form>
      )}
      {!habitats.length && (
        <p className="muted">
          No houses yet. The first one appears with your next prompt.
        </p>
      )}
      {active && (
        <section className="habitat-inspector">
          <h3>Name and prompts</h3>
          {!readOnly && (
            <form
              className="rename-habitat"
              onSubmit={async (e) => {
                e.preventDefault();
                await send(`/habitats/${active.id}`, { name: rename });
              }}
            >
              <input
                aria-label="Habitat name"
                value={rename}
                maxLength={60}
                onChange={(e) => setRename(e.target.value)}
              />
              <button disabled={!rename.trim() || rename === active.name}>
                Rename
              </button>
            </form>
          )}
          {active.members.map((m) => {
            const task = tasks.find((t) => t.id === m.id),
              chat = chats.find(
                (c) => c.threadId === m.threadId && c.turnId === m.turnId,
              );
            return (
              <article className="habitat-member" key={`${m.kind}-${m.id}`}>
                <p>{m.prompt}</p>
                <small>
                  {m.kind === "task" ? "Galaxi task" : "Codex chat"}
                  {task || chat
                    ? `, ${(task?.status || chat!.worker.status).toLowerCase()}`
                    : ""}
                </small>
                {task && onOpenTask && (
                  <button
                    className="text-button"
                    onClick={() => onOpenTask(task.id)}
                  >
                    Open this task
                  </button>
                )}
                {m.kind === "task" && !readOnly && (
                  <label>
                    House
                    <select
                      aria-label={`Habitat for ${m.prompt.slice(0, 50)}`}
                      value={active.id}
                      onChange={(e) =>
                        void send(`/habitats/${e.target.value}/assign`, {
                          kind: m.kind,
                          memberId: m.id,
                        })
                      }
                    >
                      {habitats.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
