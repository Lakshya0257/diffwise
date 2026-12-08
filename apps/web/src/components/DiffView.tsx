import type { EventChanges } from "@tripwire/types";

interface Props {
  changes: EventChanges;
  limit?: number;
}

export const DiffView = ({ changes, limit = 6 }: Props) => {
  const rows = [
    ...changes.modified.map((change, index) => ({ key: `m${index}`, kind: "modified" as const, heading: change.heading, before: change.before, after: change.after })),
    ...changes.added.map((change, index) => ({ key: `a${index}`, kind: "added" as const, heading: change.heading, before: "", after: change.text })),
    ...changes.removed.map((change, index) => ({ key: `r${index}`, kind: "removed" as const, heading: change.heading, before: change.text, after: "" })),
  ];
  const shown = rows.slice(0, limit);

  return (
    <div className="diff">
      {shown.map((row) => (
        <div key={row.key} className={`diff-row diff-${row.kind}`}>
          {row.heading && <div className="diff-heading">{row.heading}</div>}
          {row.kind === "modified" && (
            <div className="diff-pair">
              <span className="diff-before">{row.before}</span>
              <span className="diff-arrow" aria-hidden="true">→</span>
              <span className="diff-after">{row.after}</span>
            </div>
          )}
          {row.kind === "added" && (
            <div className="diff-line">
              <span className="diff-sign">+</span>
              <span className="diff-after">{row.after}</span>
            </div>
          )}
          {row.kind === "removed" && (
            <div className="diff-line">
              <span className="diff-sign">−</span>
              <span className="diff-before">{row.before}</span>
            </div>
          )}
        </div>
      ))}
      {rows.length > shown.length && <div className="diff-more">{rows.length - shown.length} more changes</div>}
    </div>
  );
};
