import type { ReactNode } from "react";

const inline = (text: string): ReactNode[] =>
  text
    .split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/)
    .map((part, i) =>
      part.length > 2 && part.startsWith("`") ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : part.length > 4 && part.startsWith("**") ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );

/** A recorded message. Shows code and bold as written, and nothing fancier. */
export function Prose({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/```[^\n]*\n([\s\S]*?)```/)
        .map((block, i) =>
          i % 2 ? (
            <pre key={i}>{block.replace(/\n$/, "")}</pre>
          ) : block.trim() ? (
            <p key={i}>{inline(block.trim())}</p>
          ) : null,
        )}
    </>
  );
}

const kind = (line: string) =>
  /^(\+\+\+|---|diff |index |\*\*\* )/.test(line)
    ? "file"
    : line.startsWith("@@")
      ? "place"
      : line.startsWith("+")
        ? "added"
        : line.startsWith("-")
          ? "removed"
          : undefined;

/** Lines added and removed, for a patch that has any. */
export function patchSize(patch = "") {
  const kinds = patch.split("\n").map(kind);
  return {
    added: kinds.filter((k) => k === "added").length,
    removed: kinds.filter((k) => k === "removed").length,
  };
}

/** A patch with its added and removed lines told apart. */
export function Patch({ text }: { text: string }) {
  return (
    <pre className="patch">
      {text
        .replace(/\n$/, "")
        .split("\n")
        .map((line, i) => (
          <span key={i} data-line={kind(line)}>
            {line + "\n"}
          </span>
        ))}
    </pre>
  );
}
