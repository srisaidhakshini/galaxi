import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import City, { type CameraCommand } from "./City";
import { isMood, moods, type Mood } from "./scene/atmosphere";
import { WatchDialog, WatchedChat } from "./WatchedChat";
import { Icon } from "./Icon";
import { HabitatsPanel } from "./HabitatsPanel";
import { HouseMark, Mark } from "./House";
import { Patch, Prose } from "./Recorded";
import { count, houseStatus, sentence, when, working } from "./houses";
import { habitatPromptCount } from "../shared/habitatGrowth";
import {
  level,
  terminal,
  currentObservedChat,
  type Snapshot,
  type Project,
  type Task,
  type Worker,
  type PendingRequest,
  type ObservedChat,
} from "../shared/domain";
import {
  CompanionClient,
  CompanionHttpError,
  type CompanionConnection,
} from "./companionClient";
import { ConnectCompanion, BrowserConnections } from "./CompanionPanel";
import "@fontsource-variable/national-park";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./interface.css";
import { pairedMutationAllowed } from "../shared/companionPermissions";
import { ApproveBrowser, DesktopSetup } from "./DesktopSetup";
import { MacNotice } from "./MacNotice";
import { onMac } from "./platform";
const companion = new CompanionClient();
async function api(path: string, body?: unknown) {
  return companion.request(path, body);
}
const tone = (status: string) =>
  ["succeeded", "passed", "completed"].includes(status)
    ? "good"
    : status === "failed"
      ? "bad"
      : status === "waiting"
        ? "ask"
        : undefined;
function Badge({ status }: { status: string }) {
  return (
    <span className="badge" data-tone={tone(status)}>
      {status}
    </span>
  );
}
function RequestCard({
  request,
  send,
}: {
  request: PendingRequest;
  send: (path: string, body: unknown) => Promise<any>;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  return (
    <article className="request">
      <h3>
        {request.method.includes("UserInput")
          ? `${request.workerId} has a question`
          : `${request.workerId} needs your permission`}
      </h3>
      <p>
        {request.params.reason || "Read the request below before you answer."}
      </p>
      {request.params.command && <pre>{request.params.command}</pre>}
      <details>
        <summary>Full request</summary>
        <pre>{JSON.stringify(request.params, null, 2)}</pre>
      </details>
      {request.params.questions?.map((q: any) => (
        <label key={q.id}>
          {q.question}
          {q.options?.length ? (
            <select
              value={answers[q.id] || ""}
              onChange={(e) =>
                setAnswers({ ...answers, [q.id]: e.target.value })
              }
            >
              <option value="">Choose an answer</option>
              {q.options.map((o: any) => (
                <option key={o.label} value={o.label}>
                  {o.label}: {o.description}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={answers[q.id] || ""}
              onChange={(e) =>
                setAnswers({ ...answers, [q.id]: e.target.value })
              }
            />
          )}
        </label>
      ))}
      <div className="button-row">
        {request.method.includes("UserInput") ? (
          <button
            className="primary"
            onClick={() =>
              void send("/requests/" + request.id, {
                answers: Object.fromEntries(
                  Object.entries(answers).map(([k, v]) => [k, [v]]),
                ),
              })
            }
          >
            Send answers
          </button>
        ) : (
          ["accept", "decline", "cancel"]
            .filter(
              (d) => !request.method.includes("permissions") || d !== "cancel",
            )
            .filter(
              (d) =>
                !request.params.availableDecisions ||
                request.params.availableDecisions.includes(d),
            )
            .map((d) => (
              <button
                key={d}
                className={d === "accept" ? "primary" : ""}
                onClick={() =>
                  void send("/requests/" + request.id, { decision: d })
                }
              >
                {d === "accept"
                  ? "Allow once"
                  : d === "decline"
                    ? "Decline"
                    : "Cancel"}
              </button>
            ))
        )}
      </div>
    </article>
  );
}
/** The chat being followed right now, with a light in its window. */
function NowWatching({
  chat,
  plot,
  onVisit,
}: {
  chat: ObservedChat;
  plot?: number;
  onVisit: () => void;
}) {
  const busy = chat.connected && working(chat.worker.status);
  return (
    <button className="watch-linkbar" onClick={onVisit}>
      <HouseMark plot={plot ?? 0} lit={busy} />
      <strong>{chat.name}</strong>
      <span>
        {!chat.connected
          ? "Disconnected"
          : busy
            ? sentence(chat.worker.status)
            : "Watching"}
      </span>
    </button>
  );
}
const duration = (from: string, to: string) => {
  const s = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
function App() {
  const [state, setState] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [connection, setConnection] = useState<CompanionConnection>();
  const [bootstrapping, setBootstrapping] = useState(true);
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const [connectionReason, setConnectionReason] = useState("");
  const [connectionPhase, setConnectionPhase] = useState("Connecting");
  const [managingConnections, setManagingConnections] = useState(false);
  const readOnly = connection?.mode === "paired";
  const canPrompt = connection?.permission !== "read";
  const [selected, setSelected] = useState(
    localStorage.getItem("city-project") || "",
  );
  const [tab, setTab] = useState(localStorage.getItem("city-tab") || "Chat");
  const [taskId, setTaskId] = useState("");
  const [adding, setAdding] = useState(false);
  const [watchPicker, setWatchPicker] = useState(false);
  const [cityExecution, setCityExecution] = useState(false);
  const [search, setSearch] = useState("");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [simple, setSimple] = useState(
    localStorage.getItem("city-simple") === "true",
  );
  const [mood, setMood] = useState<Mood>(() => {
    const saved = localStorage.getItem("city-mood");
    return isMood(saved) ? saved : "day";
  });
  const [motion, setMotion] = useState(
    localStorage.getItem("city-motion") !== "reduced" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // The page follows the light in the village, and the same motion choice.
  useEffect(() => {
    document.documentElement.dataset.mood = mood;
    document.documentElement.dataset.motion = motion ? "on" : "off";
  }, [mood, motion]);
  const [reset, setReset] = useState(0);
  const [pan, setPan] = useState(true);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>();
  const moveCamera = (action: CameraCommand["action"]) =>
    setCameraCommand({ action, id: Date.now() });
  const [focus, setFocus] = useState<number>();
  const [selectedHabitat, setSelectedHabitat] = useState(
    localStorage.getItem("city-habitat") || "",
  );
  const [focusHabitat, setFocusHabitat] = useState<string | undefined>(
    localStorage.getItem("city-habitat") || undefined,
  );
  const [habitatPreference, setHabitatPreference] = useState("");
  const [inspectedWorker, setWorker] = useState<Worker>();
  const [concurrency, setConcurrency] = useState(2);
  const [follow, setFollow] = useState(false);
  const [target, setTarget] = useState("lead");
  const [applyConfirm, setApplyConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [panelWidth, setPanelWidth] = useState(() =>
    Math.max(
      350,
      Math.min(620, Number(localStorage.getItem("city-panel-width")) || 440),
    ),
  );
  const resize = useRef<{ x: number; width: number } | undefined>(undefined);
  const cursor = useRef(0);
  const refreshing = useRef(false);
  const refreshQueued = useRef(false);
  const networkError = useRef("");
  useEffect(() => {
    if (
      !state ||
      !selectedHabitat ||
      state.habitats?.some((h) => h.id === selectedHabitat)
    )
      return;
    const home = state.habitats?.find(
      (h) => h.projectId === selected && h.chatThreadId,
    );
    setSelectedHabitat(home?.id || "");
    setFocusHabitat(home?.id);
    setHabitatPreference("");
    setReset((n) => n + 1);
  }, [state?.habitats, selected, selectedHabitat]);
  async function refresh() {
    if (refreshing.current) {
      refreshQueued.current = true;
      return;
    }
    refreshing.current = true;
    const identity = companion.token;
    try {
      const s: Snapshot = await api("/state?after=" + cursor.current);
      if (companion.token !== identity) return;
      setState((prev) => {
        const events = [...(prev?.events || []), ...s.events].filter(
          (e, i, all) => all.findIndex((x) => x.id === e.id) === i,
        );
        cursor.current = Math.max(cursor.current, ...s.events.map((e) => e.id));
        return { ...s, events };
      });
      setConnected(true);
      if (networkError.current) {
        const previous = networkError.current;
        setError((value) => (value === previous ? "" : value));
        networkError.current = "";
      }
    } catch (e) {
      if (companion.token !== identity) return;
      if (e instanceof CompanionHttpError && e.status === 401) {
        companion.forget();
        setConnection(undefined);
        setState(undefined);
        setConnectionReason(
          "Connection expired or revoked. Pair again from your local companion.",
        );
        setConnectionEpoch((n) => n + 1);
      }
      setConnected(false);
      setConnectionPhase("Reconnecting");
      networkError.current = "Companion unavailable. Reconnecting…";
      setError(networkError.current);
    } finally {
      refreshing.current = false;
      if (refreshQueued.current) {
        refreshQueued.current = false;
        if (companion.token === identity) void refresh();
      }
    }
  }
  useEffect(() => {
    const abort = new AbortController();
    setBootstrapping(true);
    let timer: ReturnType<typeof setInterval> | undefined;
    const wait = () =>
      new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(t);
          abort.signal.removeEventListener("abort", done);
          resolve();
        };
        const t = setTimeout(done, 2000);
        abort.signal.addEventListener("abort", done, { once: true });
      });
    void (async () => {
      try {
        const info = await companion.bootstrap(abort.signal);
        if (abort.signal.aborted) return;
        setBootstrapping(false);
        setConnection(info);
        setConnectionReason("");
        setConnectionPhase("Connected");
        setConnected(true);
        setError("");
        void refresh();
        timer = setInterval(() => void refresh(), 5000);
        while (!abort.signal.aborted) {
          try {
            await companion.events(abort.signal, () => {
              if (!abort.signal.aborted) {
                setConnectionPhase("Connected");
                void refresh();
              }
            });
          } catch {
            if (!abort.signal.aborted) {
              setConnected(false);
              setConnectionPhase("Reconnecting");
              await wait();
            }
          }
        }
      } catch (e) {
        if (!abort.signal.aborted) {
          setBootstrapping(false);
          setConnection(undefined);
          setConnected(false);
          setConnectionPhase("Offline");
          setConnectionReason(
            (previous) =>
              previous || (e instanceof Error ? e.message : String(e)),
          );
        }
      }
    })();
    return () => {
      abort.abort();
      clearInterval(timer);
    };
  }, [connectionEpoch]);
  useEffect(() => {
    localStorage.setItem("city-project", selected);
    setTaskId("");
    setWorker(undefined);
    setApplyConfirm(false);
  }, [selected]);
  useEffect(
    () => localStorage.setItem("city-habitat", selectedHabitat),
    [selectedHabitat],
  );
  useEffect(() => localStorage.setItem("city-tab", tab), [tab]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAdding(false);
        setWatchPicker(false);
        setManagingConnections(false);
        setWorker(undefined);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const worker = inspectedWorker
    ? [
        ...(state?.tasks.flatMap((t) => t.workers) || []),
        ...(state?.observedChats?.map((c) => c.worker) || []),
      ].find(
        (w) =>
          w.workspace === inspectedWorker.workspace &&
          w.id === inspectedWorker.id,
      ) || inspectedWorker
    : undefined;
  const projects = state?.projects || [],
    tasks = state?.tasks || [],
    project = projects.find((p) => p.id === selected),
    projectTasks = tasks.filter((t) => t.projectId === selected);
  const projectHabitats =
    state?.habitats?.filter((h) => h.projectId === selected) || [];
  const selectedHouse = projectHabitats.find((h) => h.id === selectedHabitat);
  const houseTasks = selectedHabitat
    ? projectTasks.filter((t) => t.habitatId === selectedHabitat)
    : projectTasks;
  const task = houseTasks.find((t) => t.id === taskId) || houseTasks.at(-1);
  const projectChats =
    state?.observedChats?.filter((c) => c.projectId === selected) || [];
  const observed = selectedHabitat
    ? projectChats.find(
        (c) =>
          c.habitatId === selectedHabitat ||
          c.threadId === selectedHouse?.chatThreadId,
      )
    : currentObservedChat(projectChats);
  const watching =
    (!!observed || !!selectedHouse?.chatThreadId) && !cityExecution;
  const active = houseTasks.find((t) => !terminal(t.status));
  const events = (state?.events || []).filter((e) => e.taskId === task?.id);
  const requests = state?.requests.filter((r) => r.taskId === task?.id) || [];
  async function send(path: string, body: unknown) {
    if (readOnly && !pairedMutationAllowed(connection?.permission, path)) {
      setError(
        "This browser has read-only access. Make changes from the local companion.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api(path, body);
      await refresh();
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  function showVillage() {
    setFocus(undefined);
    setFocusHabitat(undefined);
    setReset((x) => x + 1);
  }
  function select(id: string) {
    setSelectedHabitat("");
    setHabitatPreference("");
    setFocusHabitat(undefined);
    setFocus(projects.find((p) => p.id === id)?.plot);
    setReset((x) => x + 1);
    setCityExecution(false);
    setTaskId("");
    setWorker(undefined);
    setApplyConfirm(false);
    setSelected(id);
    setTab("Chat");
  }
  function visitHabitat(id: string, projectId = selected) {
    select(projectId);
    setSelectedHabitat(id);
    setHabitatPreference(id);
    setFocusHabitat(id);
    setTab("Chat");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !prompt.trim()) return;
    const r =
      follow && active
        ? await send(`/tasks/${active.id}/steer`, {
            text: prompt,
            workerId: target,
          })
        : await send("/tasks", {
            projectId: project.id,
            prompt,
            concurrency,
            ...(habitatPreference ? { habitatId: habitatPreference } : {}),
          });
    if (r) {
      setPrompt("");
      if (r.id) setTaskId(r.id);
      if (r.habitatId) {
        setSelectedHabitat(r.habitatId);
        setFocusHabitat(r.habitatId);
        setReset((x) => x + 1);
      }
    }
  }
  // The header counts what it names: one project, or the whole village.
  const here = <T extends { projectId: string }>(list: T[] = []) =>
    project ? list.filter((x) => x.projectId === project.id) : list;
  const shownHouses = here(state?.habitats);
  const atWork =
    here(tasks)
      .filter((t) => !terminal(t.status))
      .flatMap((t) => t.workers)
      .filter((w) => w.threadId).length +
    here(state?.observedChats).filter(
      (c) => c.connected && working(c.worker.status),
    ).length;
  // Whoever is working now: a running task first, then a watched chat.
  const crew =
    tasks.filter((t) => !terminal(t.status) && t.habitatId).at(-1) ||
    currentObservedChat(state?.observedChats?.filter((c) => c.habitatId));
  async function disconnectBrowser() {
    try {
      await companion.disconnect();
    } catch {
    } finally {
      cursor.current = 0;
      setConnection(undefined);
      setState(undefined);
      setConnectionReason(
        "Browser disconnected. Enter a new code to reconnect.",
      );
      setConnectionEpoch((n) => n + 1);
    }
  }
  if (!connection && bootstrapping)
    return (
      <main className="companion-gate">
        <p className="gate-status" role="status">
          <Mark size={28} /> Looking for Galaxi on this computer
        </p>
      </main>
    );
  if (!connection && onMac()) return <MacNotice />;
  if (!connection)
    return (
      <ConnectCompanion
        reason={connectionReason}
        onConnect={async (address, code) => {
          await companion.pair(address, code);
          cursor.current = 0;
          setState(undefined);
          setConnectionEpoch((n) => n + 1);
        }}
      />
    );
  return (
    <div className={"app " + (readOnly ? "paired-readonly" : "")}>
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Galaxi home">
          <Mark size={26} /> galaxi
        </a>
        <div className="search-wrap">
          <Icon name="search" size={16} />
          <input
            className="search"
            aria-label="Search projects and houses"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <nav className="projects" aria-label="Projects and houses">
          <button
            className="nav-current"
            aria-current={!selected || undefined}
            onClick={() => {
              setSelected("");
              showVillage();
            }}
          >
            <Icon name="map" size={16} /> Whole village
          </button>
          <div className="project-heading">
            <span>Projects</span>
            <button
              title="Add project"
              aria-label="Add project"
              disabled={readOnly}
              onClick={() => setAdding(true)}
            >
              <Icon name="plus" size={16} />
            </button>
          </div>
          {projects.map((p) => {
            const houses = (state?.habitats || []).filter(
                (h) => h.projectId === p.id,
              ),
              find = search.trim().toLowerCase(),
              found =
                !find || p.name.toLowerCase().includes(find)
                  ? houses
                  : houses.filter((h) => h.name.toLowerCase().includes(find));
            if (find && !found.length && !p.name.toLowerCase().includes(find))
              return null;
            const t = tasks.filter((t) => t.projectId === p.id).at(-1);
            const watched = currentObservedChat(
              state?.observedChats?.filter((c) => c.projectId === p.id),
            );
            const note =
              watched && !watched.connected
                ? "Disconnected"
                : t && !terminal(t.status)
                  ? sentence(t.status)
                  : !houses.length && watched && working(watched.worker.status)
                    ? sentence(watched.worker.status)
                    : "";
            return (
              <div className="project-group" key={p.id}>
                <button
                  className="project-nav"
                  aria-current={
                    (selected === p.id && !selectedHabitat) || undefined
                  }
                  onClick={() => select(p.id)}
                >
                  <strong>{p.name}</strong>
                  {note && <small>{note}</small>}
                </button>
                {found.map((h) => {
                  const status = houseStatus(
                    h,
                    tasks,
                    state?.observedChats || [],
                  );
                  return (
                    <button
                      key={h.id}
                      className="house-nav"
                      aria-current={
                        (selected === p.id && selectedHabitat === h.id) ||
                        undefined
                      }
                      onClick={() => visitHabitat(h.id, p.id)}
                    >
                      <HouseMark plot={h.plot} lit={status.lit} />
                      <span>{h.name}</span>
                      {status.label && (
                        <small data-urgent={status.urgent}>
                          {status.label}
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!projects.length && (
            <p className="nav-empty">
              No projects yet. Connect a repository and its chats move in.
            </p>
          )}
        </nav>
        <div className="sidebar-bottom">
          <p className="runtime-state">
            <span
              className="status-dot"
              data-on={!!state?.runtime.connected}
              aria-hidden="true"
            />
            {!state?.runtime.connected
              ? "Codex unavailable"
              : state.runtime.authenticated
                ? "Codex connected"
                : "Codex needs you to sign in"}
            <button
              title="Reconnect Codex"
              aria-label="Reconnect runtime"
              disabled={readOnly}
              onClick={() => void send("/runtime/reconnect", {})}
            >
              <Icon name="refresh" size={16} />
            </button>
          </p>
          {!!state?.runtime.connected && !state.runtime.authenticated && (
            <p className="nav-empty">
              Run <code>codex login</code>, then reconnect.
            </p>
          )}
          {!readOnly && (
            <button
              className="side-action"
              onClick={() => setManagingConnections(true)}
            >
              <Icon name="link" size={16} /> Browser connections
            </button>
          )}
          {readOnly && (
            <button className="side-action" onClick={disconnectBrowser}>
              <Icon name="close" size={16} /> Disconnect browser
            </button>
          )}
          {readOnly && !connected && (
            <button
              className="side-action"
              onClick={() => {
                companion.forget();
                setConnection(undefined);
                setState(undefined);
                setConnectionReason(
                  "Get a fresh code from your local companion to pair again.",
                );
                setConnectionEpoch((n) => n + 1);
              }}
            >
              <Icon name="refresh" size={16} /> Pair again
            </button>
          )}
        </div>
      </aside>
      <main>
        {!readOnly && (
          <DesktopSetup
            api={api}
            authenticated={!!state?.runtime.authenticated}
          />
        )}
        <header className="topbar">
          <h1>{project ? project.name : "Village"}</h1>
          <p className="stats">
            {!shownHouses.length
              ? "No houses yet"
              : count(shownHouses.length, "house") +
                (atWork
                  ? `, ${count(atWork, "builder")} at work`
                  : ", all quiet")}
          </p>
          {!!state?.observedChats?.length && (
            <NowWatching
              chat={currentObservedChat(state.observedChats)!}
              plot={
                state.habitats?.find(
                  (h) =>
                    h.id ===
                    currentObservedChat(state.observedChats)?.habitatId,
                )?.plot
              }
              onVisit={() => {
                const c = currentObservedChat(state.observedChats)!;
                const p = projects.find((p) => p.id === c.projectId);
                select(c.projectId);
                if (c.habitatId) {
                  setSelectedHabitat(c.habitatId);
                  setFocusHabitat(c.habitatId);
                }
                if (p) {
                  setFocus(p.plot);
                  setReset((x) => x + 1);
                }
              }}
            />
          )}
          <p className="top-status">
            <span
              className="status-dot"
              data-on={connected}
              aria-hidden="true"
            />
            {connected ? "Companion connected" : connectionPhase}
            {readOnly && (
              <span>
                {canPrompt ? "Prompts enabled" : "Read-only paired browser"}
              </span>
            )}
          </p>
          <button
            className={projects.length ? "" : "primary"}
            disabled={readOnly}
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" size={16} /> Connect repository
          </button>
        </header>
        <div className="mobile-connection-actions">
          {readOnly ? (
            <>
              <button onClick={disconnectBrowser}>Disconnect browser</button>
              {!connected && (
                <button
                  onClick={() => {
                    companion.forget();
                    cursor.current = 0;
                    setConnection(undefined);
                    setState(undefined);
                    setConnectionReason(
                      "Get a fresh code from your local companion.",
                    );
                    setConnectionEpoch((n) => n + 1);
                  }}
                >
                  Pair again
                </button>
              )}
            </>
          ) : (
            <button onClick={() => setManagingConnections(true)}>
              Browser connections
            </button>
          )}
        </div>
        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        {!!state?.requests.length && !requests.length && (
          <button
            className="urgent-banner"
            onClick={() =>
              select(
                tasks.find((t) => t.id === state.requests[0].taskId)!.projectId,
              )
            }
          >
            <Icon name="alert" size={16} /> A worker is waiting for your answer
            <strong>Open it</strong>
          </button>
        )}
        <section className={`city-shell ${project ? "with-panel" : ""}`}>
          <div className="world">
            <div className="world-top">
              {!simple ? (
                <div
                  className="time-of-day"
                  style={
                    { "--mood": moods.indexOf(mood) } as React.CSSProperties
                  }
                  role="group"
                  aria-label="Time of day"
                >
                  {moods.map((m) => (
                    <button
                      key={m}
                      data-time-of-day={m}
                      aria-pressed={mood === m}
                      aria-label={m[0].toUpperCase() + m.slice(1)}
                      onClick={() => {
                        setMood(m);
                        localStorage.setItem("city-mood", m);
                      }}
                    >
                      <Icon name={m} size={15} />
                      <span>{m[0].toUpperCase() + m.slice(1)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <i />
              )}
              <div className="view-tools">
                {!simple && crew && (
                  <button
                    className="find-crew"
                    title="Find whoever is working"
                    aria-label="Find current crew"
                    onClick={() =>
                      visitHabitat(crew.habitatId!, crew.projectId)
                    }
                  >
                    <Icon name="target" size={16} /> <span>Find crew</span>
                  </button>
                )}
                <button
                  title="Show the whole village"
                  aria-label="Reset city camera"
                  onClick={showVillage}
                >
                  <Icon name="home" size={16} /> <span>Reset view</span>
                </button>
                <button
                  title={
                    simple
                      ? "Show the 3D village"
                      : "Show houses as a plain list"
                  }
                  aria-label={simple ? "3D view" : "Simple view"}
                  onClick={() => {
                    setSimple(!simple);
                    localStorage.setItem("city-simple", String(!simple));
                  }}
                >
                  <Icon name={simple ? "world" : "list"} size={16} />{" "}
                  <span>{simple ? "3D view" : "Simple view"}</span>
                </button>
              </div>
            </div>
            <City
              projects={projects}
              tasks={tasks}
              selected={selected}
              onSelect={(id) => {
                select(id);
                setTab("Habitats");
              }}
              onWorker={setWorker}
              motion={motion}
              mood={mood}
              simple={simple}
              reset={reset}
              focus={focus}
              onFail={() => setSimple(true)}
              pan={pan}
              cameraCommand={cameraCommand}
              observedChats={state?.observedChats}
              habitats={state?.habitats}
              selectedHabitat={selectedHabitat}
              focusHabitat={focusHabitat}
              onSelectHabitat={visitHabitat}
            />
            {!projects.length && (
              <div className="city-welcome">
                <div>
                  <strong>The first house goes here</strong>
                  <span>
                    Connect a Git repository. Each of its Codex chats gets a
                    house.
                  </span>
                </div>
                <button className="primary" onClick={() => setAdding(true)}>
                  Choose a repository
                </button>
              </div>
            )}
            {!simple && (
              <div
                className="camera-tools"
                role="toolbar"
                aria-label="City camera controls"
              >
                <div>
                  <button
                    aria-label="Pan camera with drag"
                    aria-pressed={pan}
                    onClick={() => setPan(true)}
                  >
                    <Icon name="move" size={16} /> <span>Move</span>
                  </button>
                  <button
                    aria-label="Orbit camera with drag"
                    aria-pressed={!pan}
                    onClick={() => setPan(false)}
                  >
                    <Icon name="orbit" size={16} /> <span>Orbit</span>
                  </button>
                </div>
                <div>
                  <button
                    aria-label="Rotate camera left"
                    onClick={() => moveCamera("left")}
                  >
                    <Icon name="turnLeft" size={16} />
                  </button>
                  <button
                    aria-label="Rotate camera right"
                    onClick={() => moveCamera("right")}
                  >
                    <Icon name="turnRight" size={16} />
                  </button>
                </div>
                <div>
                  <button aria-label="Zoom in" onClick={() => moveCamera("in")}>
                    <Icon name="plus" size={16} />
                  </button>
                  <button
                    aria-label="Zoom out"
                    onClick={() => moveCamera("out")}
                  >
                    <Icon name="minus" size={16} />
                  </button>
                  <button
                    aria-label="Top down view"
                    onClick={() => moveCamera("top")}
                  >
                    <Icon name="top" size={16} />
                  </button>
                </div>
              </div>
            )}
            <div className="world-bottom">
              {!simple && (
                <span className="keys">
                  {pan ? "Drag to move" : "Drag to orbit"}, or use <kbd>W</kbd>
                  <kbd>A</kbd>
                  <kbd>S</kbd>
                  <kbd>D</kbd>
                </span>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={!motion}
                  onChange={(e) => {
                    setMotion(!e.target.checked);
                    localStorage.setItem(
                      "city-motion",
                      e.target.checked ? "reduced" : "animated",
                    );
                  }}
                />{" "}
                Reduced motion
              </label>
            </div>
          </div>
          {project && (
            <aside
              className="detail-panel"
              style={
                { "--panel-width": `${panelWidth}px` } as React.CSSProperties
              }
            >
              <div
                className="panel-resizer"
                role="separator"
                aria-label="Resize project panel"
                aria-orientation="vertical"
                aria-valuemin={350}
                aria-valuemax={620}
                aria-valuenow={panelWidth}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                    e.preventDefault();
                    const width = Math.max(
                      350,
                      Math.min(
                        620,
                        panelWidth + (e.key === "ArrowLeft" ? 20 : -20),
                      ),
                    );
                    setPanelWidth(width);
                    localStorage.setItem("city-panel-width", String(width));
                  }
                }}
                onPointerDown={(e) => {
                  resize.current = { x: e.clientX, width: panelWidth };
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.preventDefault();
                }}
                onPointerMove={(e) => {
                  if (resize.current)
                    setPanelWidth(
                      Math.max(
                        350,
                        Math.min(
                          620,
                          resize.current.width + resize.current.x - e.clientX,
                        ),
                      ),
                    );
                }}
                onPointerUp={(e) => {
                  resize.current = undefined;
                  e.currentTarget.releasePointerCapture(e.pointerId);
                  localStorage.setItem("city-panel-width", String(panelWidth));
                }}
                onPointerCancel={() => {
                  resize.current = undefined;
                }}
              >
                <span />
              </div>
              <div className="panel-header">
                {selectedHouse && (
                  <HouseMark
                    plot={selectedHouse.plot}
                    lit={houseStatus(selectedHouse, tasks, projectChats).lit}
                    size={36}
                  />
                )}
                <div className="panel-title">
                  <h2>{selectedHouse?.name || project.name}</h2>
                  <p title={project.path}>
                    {selectedHouse
                      ? `${project.name}, ${count(habitatPromptCount(selectedHouse), "prompt")}`
                      : `Level ${level(project.successes)}, ${count(projectHabitats.length, "house")} in ${project.path}`}
                  </p>
                </div>
                <div className="panel-actions">
                  <button
                    title="Watch another Codex chat"
                    aria-label="Watch Codex chat"
                    disabled={readOnly}
                    onClick={() => setWatchPicker(true)}
                  >
                    <Icon name="eye" size={16} />
                  </button>
                  <button
                    title="Show the whole project"
                    aria-label="Focus district"
                    onClick={() => {
                      setFocus(project.plot);
                      setFocusHabitat(undefined);
                      setReset((x) => x + 1);
                    }}
                  >
                    <Icon name="target" size={16} />
                  </button>
                  <button
                    title="Copy the workspace path"
                    aria-label="Copy workspace"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(task?.workspace || project.path)
                        .then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1600);
                        })
                        .catch(() => setError("Clipboard unavailable"))
                    }
                  >
                    <Icon name={copied ? "check" : "copy"} size={16} />
                  </button>
                  <button
                    title="Close"
                    aria-label="Close project"
                    onClick={() => setSelected("")}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              </div>
              <div className="tabs" role="tablist">
                {[
                  "Habitats",
                  "Chat",
                  "Activity",
                  "Changes",
                  "Checks",
                  "History",
                ].map((t) => (
                  <button
                    role="tab"
                    aria-selected={tab === t}
                    key={t}
                    onClick={() => setTab(t)}
                  >
                    {t === "Habitats" ? "Houses" : t}
                    {t === "Checks" &&
                      !watching &&
                      task?.checks.some((c) => c.status === "failed") && (
                        <span className="tab-alert" title="A check failed" />
                      )}
                  </button>
                ))}
              </div>
              <div className="panel-content">
                {tab === "Habitats" && (
                  <HabitatsPanel
                    readOnly={readOnly}
                    projectId={project.id}
                    habitats={projectHabitats}
                    tasks={projectTasks}
                    chats={
                      state?.observedChats?.filter(
                        (c) => c.projectId === project.id,
                      ) || []
                    }
                    selected={selectedHabitat}
                    onSelect={(id) => visitHabitat(id)}
                    send={send}
                    onOpenTask={(id) => {
                      setTaskId(id);
                      setCityExecution(true);
                      setTab("Chat");
                    }}
                  />
                )}
                {watching && observed && tab !== "Habitats" && (
                  <WatchedChat
                    key={observed.threadId}
                    chat={observed}
                    tab={tab}
                    load={api}
                    named={!selectedHouse}
                    onTabChange={setTab}
                    onRefresh={refresh}
                  />
                )}
                {watching && !observed && tab !== "Habitats" && (
                  <div className="panel-empty">
                    <h3>This house’s chat is not connected</h3>
                    <p>
                      Watch it again to see its messages, changes and checks.
                    </p>
                    <button
                      className="primary"
                      disabled={readOnly}
                      onClick={() =>
                        void send("/watch", {
                          threadId: selectedHouse?.chatThreadId,
                          projectId: selected,
                        })
                      }
                    >
                      Watch this chat
                    </button>
                  </div>
                )}
                {!readOnly &&
                  requests.map((r) => (
                    <RequestCard key={r.id} request={r} send={send} />
                  ))}
                {task && !watching && tab !== "Habitats" && (
                  <div className="task-summary">
                    <p>{task.prompt}</p>
                    <small>
                      <Badge status={task.status} />, started{" "}
                      {when(task.createdAt)}
                    </small>
                    {task.error && (
                      <div className="task-error">{task.error}</div>
                    )}
                  </div>
                )}
                {!watching && tab === "Chat" && (
                  <>
                    {!task && (
                      <div className="panel-empty">
                        <h3>Give the builders a task</h3>
                        <p>
                          A lead plans the work and hands parts to up to two
                          workers. They build in a separate copy, and nothing
                          reaches your code until you apply it.
                        </p>
                        {!!project.checks.length && (
                          <p className="check-preview">
                            These must pass first:{" "}
                            {project.checks.map((c) => (
                              <code key={c}>{c}</code>
                            ))}
                          </p>
                        )}
                      </div>
                    )}
                    {task?.plan && (
                      <details className="plan" open>
                        <summary>The lead’s plan</summary>
                        <Prose text={task.plan} />
                        {task.workers
                          .filter((w) => w.role !== "Lead")
                          .map((w) => (
                            <button
                              className="assignment"
                              key={w.id}
                              onClick={() => setWorker(w)}
                            >
                              <strong>{w.id}</strong>
                              <Badge status={w.status} />
                              <span>{w.description}</span>
                              {!!w.dependencies.length && (
                                <small>
                                  Waits for {w.dependencies.join(", ")}
                                </small>
                              )}
                            </button>
                          ))}
                      </details>
                    )}
                    {task?.messages
                      .filter((m, i) => m.role !== "user" || i > 0)
                      .map((m, i) => (
                        <article className="message" key={i}>
                          <small>{m.workerId || m.role}</small>
                          <Prose text={m.text} />
                        </article>
                      ))}
                  </>
                )}
                {!watching && tab === "Activity" && (
                  <div className="activity-list">
                    {events.length ? (
                      events.map((e) => (
                        <article key={e.id}>
                          <time dateTime={e.at}>{when(e.at)}</time>
                          <div>
                            <p>{e.message}</p>
                            <small>{e.workerId || "Galaxi"}</small>
                            {e.details !== undefined && (
                              <details>
                                <summary>Details</summary>
                                <pre>{JSON.stringify(e.details, null, 2)}</pre>
                              </details>
                            )}
                          </div>
                        </article>
                      ))
                    ) : (
                      <p className="muted">
                        Each step of the task is listed here as it happens.
                      </p>
                    )}
                  </div>
                )}
                {!watching && tab === "Changes" && (
                  <>
                    {task ? (
                      <>
                        <div className="result-status">
                          <strong>
                            {task.applied
                              ? "Applied to your code"
                              : "Kept apart from your code"}
                          </strong>
                          <code>{task.workspace}</code>
                        </div>
                        {!!task.files.length && (
                          <ul className="files">
                            {task.files.map((f) => (
                              <li key={f}>{f}</li>
                            ))}
                          </ul>
                        )}
                        {task.diff ? (
                          <Patch text={task.diff} />
                        ) : (
                          <p className="muted">
                            No changes recorded yet. They appear when the work
                            is combined or stopped.
                          </p>
                        )}
                        {!readOnly &&
                          task.status === "succeeded" &&
                          !task.applied &&
                          (applyConfirm ? (
                            <div className="request">
                              <p>
                                Add this result to your original branch? Galaxi
                                stops if the branch has moved or has uncommitted
                                changes.
                              </p>
                              <div className="button-row">
                                <button
                                  className="primary"
                                  onClick={() =>
                                    void send(
                                      `/tasks/${task.id}/apply`,
                                      {},
                                    ).then(() => setApplyConfirm(false))
                                  }
                                >
                                  Apply to my branch
                                </button>
                                <button onClick={() => setApplyConfirm(false)}>
                                  Not now
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              className="primary"
                              onClick={() => setApplyConfirm(true)}
                            >
                              Apply verified result
                            </button>
                          ))}
                      </>
                    ) : (
                      <p className="muted">
                        Changes from your tasks will appear here.
                      </p>
                    )}
                  </>
                )}
                {!watching && tab === "Checks" && (
                  <>
                    {(
                      task?.checks ||
                      project.checks.map((command) => ({
                        command,
                        cwd: project.path,
                        status: "pending",
                      }))
                    ).map((c, i) => (
                      <article className="check" key={i}>
                        <code>{c.command}</code>
                        <Badge status={c.status} />
                        {"output" in c && (
                          <details>
                            <summary>Output, exit {c.exitCode}</summary>
                            <pre>{c.output || "No output"}</pre>
                          </details>
                        )}
                      </article>
                    ))}
                    <p className="muted">
                      Every check must pass on the combined result before you
                      can apply it.
                    </p>
                  </>
                )}
                {!watching && tab === "History" && (
                  <>
                    {houseTasks.length ? (
                      houseTasks.toReversed().map((t) => (
                        <button
                          className="history-item"
                          key={t.id}
                          onClick={() => {
                            setTaskId(t.id);
                            setTab("Chat");
                          }}
                        >
                          <strong>{t.prompt}</strong>
                          <small>
                            {when(t.createdAt)}, {t.status}
                            {t.endedAt
                              ? ` after ${duration(t.createdAt, t.endedAt)}`
                              : ""}
                            {t.applied ? ", applied" : ""}
                          </small>
                        </button>
                      ))
                    ) : (
                      <p className="muted">No tasks yet.</p>
                    )}
                  </>
                )}
              </div>
              {!canPrompt ? (
                <div className="watch-footer">
                  <p>
                    This browser can only look. Access ends at{" "}
                    {when(new Date(connection.expiresAt).toISOString())}.
                  </p>
                </div>
              ) : watching ? (
                <div className="watch-footer">
                  <p>Keep prompting in Codex. This house follows along.</p>
                  <div className="button-row">
                    {observed && (
                      <button
                        disabled={!canPrompt}
                        onClick={() => setCityExecution(true)}
                      >
                        Separate Galaxi task
                      </button>
                    )}
                    {observed && (
                      <button
                        className="text-button"
                        onClick={() =>
                          void send(`/watch/${observed.threadId}/stop`, {})
                        }
                      >
                        Stop watching
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <form className="composer" onSubmit={submit}>
                  {active && (
                    <div className="composer-mode">
                      <label>
                        <input
                          type="checkbox"
                          checked={follow}
                          onChange={(e) => setFollow(e.target.checked)}
                        />{" "}
                        Steer active task
                      </label>
                      {follow && (
                        <select
                          aria-label="Worker to steer"
                          value={target}
                          onChange={(e) => setTarget(e.target.value)}
                        >
                          {active.workers
                            .filter((w) => w.turnId)
                            .map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.id}
                              </option>
                            ))}
                        </select>
                      )}
                      <button
                        type="button"
                        className="danger-link"
                        onClick={() =>
                          void send(`/tasks/${active.id}/cancel`, {})
                        }
                      >
                        Stop task
                      </button>
                    </div>
                  )}
                  <textarea
                    aria-label="Coding task"
                    placeholder={
                      follow && active
                        ? "What should this worker know?"
                        : "What should the builders make?"
                    }
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    disabled={busy}
                  />
                  {!active && (
                    <div className="composer-options">
                      <label>
                        House
                        <select
                          aria-label="Task habitat"
                          value={habitatPreference}
                          onChange={(e) => setHabitatPreference(e.target.value)}
                        >
                          <option value="">Choose for me</option>
                          {projectHabitats.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Crew
                        <select
                          aria-label="Worker concurrency"
                          value={concurrency}
                          onChange={(e) =>
                            setConcurrency(Number(e.target.value))
                          }
                        >
                          <option value={2}>Lead and 2 workers</option>
                          <option value={1}>Lead and 1 worker</option>
                        </select>
                      </label>
                    </div>
                  )}
                  <div className="button-row">
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        !prompt.trim() ||
                        (!!active && !follow) ||
                        !state?.runtime.authenticated
                      }
                    >
                      {follow && active ? "Send to worker" : "Start task"}
                    </button>
                    {observed && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setCityExecution(false)}
                      >
                        Watch Codex
                      </button>
                    )}
                  </div>
                  {task &&
                    ["failed", "interrupted", "cancelled"].includes(
                      task.status,
                    ) && (
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy || !!active}
                        onClick={() =>
                          void send("/tasks", {
                            projectId: project.id,
                            prompt: task.prompt,
                            concurrency,
                            attemptOf: task.id,
                          })
                        }
                      >
                        Try this task again
                      </button>
                    )}
                </form>
              )}
            </aside>
          )}
        </section>
      </main>
      {managingConnections && !readOnly && (
        <BrowserConnections
          api={api}
          onClose={() => setManagingConnections(false)}
        />
      )}
      {watchPicker && project && (
        <WatchDialog
          project={project}
          load={api}
          send={send}
          onClose={() => setWatchPicker(false)}
        />
      )}
      {adding && (
        <div className="modal-backdrop" onClick={() => setAdding(false)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              aria-label="Close"
              onClick={() => setAdding(false)}
            >
              <Icon name="close" size={16} />
            </button>
            <h2 id="add-title">Connect a repository</h2>
            <p>
              Choose a Git repository on this computer. Tasks work in a separate
              copy, so your own checkout stays as it is.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const checks = String(f.get("checks"))
                  .split("\n")
                  .map((c) => c.trim())
                  .filter(Boolean);
                const p: Project | undefined = await send("/projects", {
                  path: f.get("path"),
                  name: f.get("name") || undefined,
                  ...(checks.length ? { checks } : {}),
                });
                if (p) {
                  setAdding(false);
                  select(p.id);
                }
              }}
            >
              <label>
                <span>
                  Project name <small>optional</small>
                </span>
                <input name="name" placeholder="Willow Studio" autoFocus />
              </label>
              {window.galaxiDesktop && (
                <button
                  type="button"
                  onClick={async (e) => {
                    const form = e.currentTarget.form;
                    const path = await window.galaxiDesktop!.pickDirectory();
                    if (path) {
                      const input = form?.elements.namedItem(
                        "path",
                      ) as HTMLInputElement;
                      if (input) input.value = path;
                    }
                  }}
                >
                  Choose folder
                </button>
              )}
              <label>
                Folder path
                <input
                  name="path"
                  required
                  placeholder="D:\Projects\willow-studio"
                />
              </label>
              <label>
                <span>
                  Checks to run <small>one command per line</small>
                </span>
                <textarea
                  name="checks"
                  placeholder={
                    "Leave empty to use your npm test, lint and build scripts"
                  }
                />
              </label>
              <p className="form-note">
                Checks run on this computer with your permissions, so only add
                commands you trust. A repository without npm scripts needs at
                least one.
              </p>
              {error && (
                <p className="task-error" role="alert">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                {busy ? "Connecting" : "Connect repository"}
              </button>
            </form>
          </section>
        </div>
      )}
      {worker && (
        <div className="modal-backdrop" onClick={() => setWorker(undefined)}>
          <section
            className="modal worker-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Worker details"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setWorker(undefined)}
              aria-label="Close"
            >
              <Icon name="close" size={16} />
            </button>
            <h2>{worker.role === worker.id ? worker.role : worker.id}</h2>
            <p>{worker.description}</p>
            <dl>
              <dt>Status</dt>
              <dd>
                <Badge status={worker.status} />
              </dd>
              <dt>Doing now</dt>
              <dd>{worker.latest}</dd>
              <dt>Should produce</dt>
              <dd>{worker.expectedOutput}</dd>
              <dt>Working in</dt>
              <dd>
                <code>{worker.workspace}</code>
              </dd>
            </dl>
            <details>
              <summary>Session details</summary>
              <pre>{JSON.stringify(worker, null, 2)}</pre>
            </details>
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  window.location.pathname === "/connect" ? <ApproveBrowser /> : <App />,
);
