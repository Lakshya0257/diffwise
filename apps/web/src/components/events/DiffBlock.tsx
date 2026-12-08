import type { EventChanges } from "@diffwise/types";

interface Hunk {
  heading: string | null;
  lines: Array<{ kind: "del" | "add"; text: string }>;
}

const toHunks = (changes: EventChanges): Hunk[] => {
  const hunks = new Map<string, Hunk>();
  const hunkFor = (heading: string | null): Hunk => {
    const key = heading ?? "";
    let hunk = hunks.get(key);
    if (!hunk) {
      hunk = { heading, lines: [] };
      hunks.set(key, hunk);
    }
    return hunk;
  };
  for (const change of changes.modified) {
    const hunk = hunkFor(change.heading);
    hunk.lines.push({ kind: "del", text: change.before }, { kind: "add", text: change.after });
  }
  for (const change of changes.removed) hunkFor(change.heading).lines.push({ kind: "del", text: change.text });
  for (const change of changes.added) hunkFor(change.heading).lines.push({ kind: "add", text: change.text });
  return [...hunks.values()];
};

export const DiffBlock = ({ changes }: { changes: EventChanges }) => {
  const hunks = toHunks(changes);
  if (hunks.length === 0) return null;
  return (
    <div className="diff" role="table" aria-label="Changed text">
      {hunks.map((hunk, index) => (
        <div key={`${hunk.heading ?? ""}-${index}`} className="diff-hunk" role="rowgroup">
          <div className="diff-hunk-head" role="row">
            {hunk.heading ?? "Page"}
          </div>
          {hunk.lines.map((line, lineIndex) => (
            <div key={lineIndex} className={`diff-line diff-${line.kind}`} role="row">
              <span className="diff-sign" aria-label={line.kind === "add" ? "added" : "removed"}>
                {line.kind === "add" ? "+" : "−"}
              </span>
              <span className="diff-text">{line.text}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
