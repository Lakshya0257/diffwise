import type { BlockDiff, EventChanges, WebhookPayload } from "@tripwire/types";
import type { EventRecord, MonitorRecord } from "./types";

const MAX_ITEMS = 50;
const MAX_TEXT = 2000;

const clip = (text: string): string => text.slice(0, MAX_TEXT);

export const toEventChanges = (diff: BlockDiff): EventChanges => ({
  added: diff.added.slice(0, MAX_ITEMS).map((block) => ({ heading: block.heading, text: clip(block.text) })),
  removed: diff.removed.slice(0, MAX_ITEMS).map((block) => ({ heading: block.heading, text: clip(block.text) })),
  modified: diff.modified.slice(0, MAX_ITEMS).map((pair) => ({
    heading: pair.after.heading,
    before: clip(pair.before.text),
    after: clip(pair.after.text),
  })),
});

export const describeDiff = (diff: BlockDiff): string => {
  const first = diff.modified[0];
  if (first) return `Changed from "${first.before.text.slice(0, 100)}" to "${first.after.text.slice(0, 100)}"`;
  const added = diff.added[0];
  if (added) return `Added "${added.text.slice(0, 200)}"`;
  const removed = diff.removed[0];
  if (removed) return `Removed "${removed.text.slice(0, 200)}"`;
  return "Page content changed";
};

export const toWebhookPayload = (event: EventRecord, monitor: Pick<MonitorRecord, "id" | "goal">): WebhookPayload => ({
  id: event.id,
  type: "change.detected",
  createdAt: event.detectedAt.toISOString(),
  monitor: { id: monitor.id, goal: monitor.goal },
  url: event.url,
  summary: event.summary,
  importance: event.importance,
  confidence: event.confidence,
  stage: event.stage,
  changes: event.changes,
});
