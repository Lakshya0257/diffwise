import type { Importance as ImportanceLevel } from "@tripwire/types";

const LABEL: Record<ImportanceLevel, string> = { high: "High", medium: "Medium", low: "Low" };

export const Importance = ({ level }: { level: ImportanceLevel }) => (
  <span className={`importance importance-${level}`}>
    <span className="importance-mark" aria-hidden="true" />
    {LABEL[level]}
  </span>
);

export const StatusText = ({ status, error }: { status: "active" | "paused" | "deleted"; error?: string | null }) => {
  if (status === "active" && error) {
    return (
      <span className="status status-error" title={error}>
        <span className="status-mark" aria-hidden="true" />
        Failing
      </span>
    );
  }
  return (
    <span className={`status status-${status}`}>
      <span className="status-mark" aria-hidden="true" />
      {status === "active" ? "Active" : status === "paused" ? "Paused" : "Deleted"}
    </span>
  );
};
