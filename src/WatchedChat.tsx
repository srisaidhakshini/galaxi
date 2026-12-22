import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { observedItems } from "../shared/observedViews";
import type { ObservedChat, Project } from "../shared/domain";
import { Icon } from "./Icon";
import { Patch, patchSize, Prose } from "./Recorded";
import { when } from "./houses";
export function WatchDialog({
  project,
  load,
  send,
  onClose,
}: {
  project: Project;
  load: (path: string) => Promise<any>;
  send: (path: string, body: unknown) => Promise<any>;
  onClose: () => void;
}) {
  const [chats, setChats] = useState<{ id: string; name: string }[]>([]),
    [id, setId] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    void load(`/projects/${project.id}/chats`)
      .then(setChats)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [project.id]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Watch a Codex chat"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
        <h2>Watch a Codex chat</h2>
        <p>
          The chat gets a house here. Keep prompting in Codex: Galaxi only reads
          what is recorded, and never changes the chat.
        </p>
        {loading ? (
          <p>Looking for this repository’s chats</p>
        ) : (
          !!chats.length && (
            <div className="watch-choices">
              {chats.map((c) => (
                <button
                  className="watch-choice"
                  key={c.id}
                  onClick={() => setId(c.id)}
                  aria-pressed={id === c.id}
                >
                  {c.name}
                  <small>{c.id.slice(-8)}</small>
                </button>
              ))}
            </div>
          )
        )}
        <label>
          Or paste a chat ID
          <input
            aria-label="Codex chat ID"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="0199c1f2-7d10-7a52-9d2e-3f1b8c5a1e01"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button
          className="primary"
          disabled={!id.trim()}
          onClick={() =>
            void send("/watch", {
              threadId: id.trim(),
              projectId: project.id,
            }).then((r) => {
              if (r) onClose();
            })
          }
        >
          Watch this chat
        </button>
      </section>
    </div>
  );
}

const LABELS: Record<string, string> = {
  userMessage: "You",
  agentMessage: "Codex",
  fileChange: "Edited",
  plan: "Plan",
  mcpToolCall: "Tool",
  dynamicToolCall: "Tool",
  collabAgentToolCall: "Handed over",
};
const ICONS: Record<string, "file" | "plan" | "note" | "tool"> = {
  fileChange: "file",
  plan: "plan",
  userMessage: "note",
  agentMessage: "note",
};

function RecordedItems({
  activity,
  tab,
}: {
  activity: ObservedChat["activity"];
  tab: string;
}) {
  return (
    <>
      {activity.map((a) => {
        if (a.kind === "commandExecution") {
          const failed =
            a.status === "failed" ||
            (a.exitCode !== undefined && a.exitCode !== 0);
          const status = failed ? "failed" : a.status || "recorded";
          return (
            <article key={a.id} className="observed-item commandExecution">
              <Icon name="terminal" size={16} />
              <details className="command-card">
                <summary>
                  <code>{a.message}</code>
                  <span
                    className="badge"
                    data-tone={
                      failed
                        ? "bad"
                        : status === "completed" && a.exitCode === 0
                          ? "good"
                          : undefined
                    }
                  >
                    {status}
                    {a.exitCode !== undefined ? ` · exit ${a.exitCode}` : ""}
                  </span>
                </summary>
                {a.message.length > 48 && <pre>{a.message}</pre>}
                {a.output ? (
                  <pre>{a.output}</pre>
                ) : (
                  <p className="muted">No output recorded.</p>
                )}
              </details>
            </article>
          );
        }
        if (a.kind === "fileChange") {
          const { added, removed } = patchSize(a.output);
          return (
            <article key={a.id} className="observed-item fileChange">
              <Icon name="file" size={16} />
              <details open={tab === "Changes"}>
                <summary>
                  <code>{a.message.replace(/^Changed: /, "")}</code>
                  {(added > 0 || removed > 0) && (
                    <span className="patch-size">
                      <span data-line="added">+{added}</span>{" "}
                      <span data-line="removed">−{removed}</span>
                    </span>
                  )}
                </summary>
                {a.output ? (
                  <Patch text={a.output} />
                ) : (
                  <p className="muted">No patch recorded for this edit.</p>
                )}
              </details>
            </article>
          );
        }
        return (
          <article key={a.id} className={`observed-item ${a.kind}`}>
            {tab !== "Chat" && (
              <Icon name={ICONS[a.kind] || "tool"} size={16} />
            )}
            <div>
              <small>{LABELS[a.kind] || "Recorded"}</small>
              <Prose text={a.message} />
              {a.output && (
                <details>
                  <summary>Recorded output</summary>
                  <pre>{a.output}</pre>
                </details>
              )}
            </div>
          </article>
        );
      })}
    </>
  );
}

export function WatchedChat({
  chat,
  tab,
  load,
  named,
  onTabChange,
  onRefresh,
}: {
  chat: ObservedChat;
  /** Show the chat's name, when no house above already does. */
  named?: boolean;
  tab: string;
  load: (path: string) => Promise<any>;
  onTabChange: (tab: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [now, setNow] = useState(Date.now);
  const [turnId, setTurnId] = useState("");
  const [archived, setArchived] = useState<{
    turnId: string;
    activity: ObservedChat["activity"];
    truncated?: boolean;
  }>();
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useEffect(() => {
    const panel = view.current?.closest<HTMLElement>(".panel-content");
    if (!panel) return;
    const onScroll = () => {
      following.current =
        panel.scrollHeight - panel.scrollTop - panel.clientHeight < 100;
    };
    panel.addEventListener("scroll", onScroll, { passive: true });
    return () => panel.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const historical = !!turnId && turnId !== chat.turnId;
  useLayoutEffect(() => {
    const panel = view.current?.closest<HTMLElement>(".panel-content");
    following.current = true;
    if (panel)
      panel.scrollTop = tab === "Chat" && !historical ? panel.scrollHeight : 0;
  }, [tab, historical, turnId]);
  useLayoutEffect(() => {
    const panel = view.current?.closest<HTMLElement>(".panel-content");
    if (panel && tab === "Chat" && !historical && following.current)
      panel.scrollTop = panel.scrollHeight;
  }, [chat.activity, chat.history, tab, historical]);
  useEffect(() => {
    if (!historical) {
      setArchived(undefined);
      setLoading(false);
      setLoadError("");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    setArchived(undefined);
    void load(
      `/watch/${encodeURIComponent(chat.threadId)}/turns/${encodeURIComponent(turnId)}`,
    )
      .then((result) => {
        if (!cancelled) setArchived(result);
      })
      .catch((e) => {
        if (!cancelled)
          setLoadError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [chat.threadId, turnId, historical, load]);
  const history = chat.history || [];
  const age = chat.checkedAt
    ? Math.max(0, Math.floor((now - Date.parse(chat.checkedAt)) / 1000))
    : undefined;
  const stale = age !== undefined && age > 15;
  const activity = historical
    ? archived?.turnId === turnId
      ? archived.activity
      : []
    : chat.activity;
  const turn = history.find(
    (t) => t.id === (historical ? turnId : chat.turnId),
  );
  const conversation =
    !historical && tab === "Chat"
      ? [
          ...history
            .toReversed()
            .filter((t) => t.id !== chat.turnId)
            .flatMap((t) =>
              t.messages.map((a) => ({ ...a, id: `${t.id}/${a.id}` })),
            ),
          ...chat.activity,
        ]
      : activity;
  const visible = observedItems(conversation, tab);
  const displayed = tab === "Chat" ? visible : visible.toReversed();
  return (
    <div
      ref={view}
      className="watched-chat"
      data-thread-id={chat.threadId}
      aria-busy={loading}
    >
      <div className="watch-summary">
        {named && <h3>{chat.name}</h3>}
        {tab !== "History" ? (
          <select
            id="watched-turn"
            aria-label="Recorded turn"
            value={historical ? turnId : ""}
            onChange={(e) => setTurnId(e.target.value)}
          >
            <option value="">
              {tab === "Chat" ? "Whole conversation" : "Latest turn"}
            </option>
            {history
              .filter((t) => t.id !== chat.turnId)
              .map((t, i) => (
                <option key={t.id} value={t.id}>
                  {t.prompt.slice(0, 80) || `Earlier turn ${i + 1}`}
                </option>
              ))}
          </select>
        ) : (
          <span className="summary-title">Recent turns</span>
        )}
        <span
          className="sync"
          data-state={!chat.connected ? "off" : stale ? "late" : "live"}
        >
          <span role="status">
            {!chat.connected
              ? "Disconnected"
              : stale
                ? "Updates delayed"
                : "Live"}
          </span>
          {age !== undefined && age >= 2 && <span>, {ago(age)} ago</span>}
        </span>
        <button
          className="icon-button"
          title="Refresh"
          aria-label="Refresh"
          disabled={refreshing}
          onClick={async () => {
            setRefreshing(true);
            try {
              await onRefresh();
            } finally {
              setRefreshing(false);
            }
          }}
        >
          <Icon name="refresh" size={16} />
        </button>
        {chat.error && <p role="alert">{chat.error}</p>}
        {historical && (
          <p className="past-turn">
            You’re reading a past turn.{" "}
            <button className="text-button" onClick={() => setTurnId("")}>
              Return to latest turn
            </button>
          </p>
        )}
      </div>
      {tab === "History" ? (
        <div className="recorded-history">
          {(history.length
            ? history
            : chat.turnId
              ? [
                  {
                    id: chat.turnId,
                    status: chat.worker.status,
                    prompt: chat.prompt,
                    startedAt: undefined,
                    messages: [],
                  },
                ]
              : []
          ).map((t) => (
            <button
              className="history-item"
              key={t.id}
              onClick={() => {
                setTurnId(t.id === chat.turnId ? "" : t.id);
                onTabChange("Chat");
              }}
            >
              <strong>{t.prompt || "Recorded turn"}</strong>
              <small>
                {t.id === chat.turnId ? "Latest" : turnStatus(t.status)}
                {t.startedAt ? `, ${when(t.startedAt)}` : ""}
              </small>
            </button>
          ))}
          {!history.length && !chat.turnId && (
            <p className="muted">No turns recorded yet.</p>
          )}
          {chat.historyHasMore && (
            <p className="muted">
              These are the 20 most recent turns. Older ones are in Codex.
            </p>
          )}
        </div>
      ) : (
        <>
          {loading && (
            <p className="muted" role="status">
              Opening this turn
            </p>
          )}
          {loadError && <p role="alert">{loadError}</p>}
          {tab === "Chat" &&
            !visible.some((a) => a.kind === "userMessage") &&
            (historical ? turn?.prompt : chat.prompt) && (
              <div className="observed-item userMessage watched-prompt">
                <div>
                  <small>You</small>
                  <Prose text={(historical ? turn?.prompt : chat.prompt)!} />
                </div>
              </div>
            )}
          <RecordedItems activity={displayed} tab={tab} />
          {!loading && !loadError && !displayed.length && (
            <p className="muted">
              {tab === "Checks"
                ? "No checks were run in this turn yet."
                : tab === "Changes"
                  ? "No files were changed in this turn yet."
                  : "Nothing recorded here yet."}
            </p>
          )}
          {(historical ? archived?.truncated : chat.activityTruncated) && (
            <p className="view-note">
              These are the latest 100 items in this turn. Earlier ones are in
              Codex.
            </p>
          )}
          {tab === "Changes" && !!displayed.length && (
            <p className="view-note">
              Edits made by a command may not include a patch.
            </p>
          )}
          {tab === "Checks" && !!displayed.length && (
            <p className="view-note">
              These are the checks Codex ran. Passing them doesn’t prove the
              whole project works.
            </p>
          )}
        </>
      )}
    </div>
  );
}

const ago = (s: number) =>
  s < 60
    ? `${s}s`
    : s < 3600
      ? `${Math.floor(s / 60)} min`
      : `${Math.floor(s / 3600)} h`;
const turnStatus = (status: string) =>
  ({ completed: "Finished", inProgress: "In progress", failed: "Failed" })[
    status
  ] || "Recorded";
