import type { ChangeEventView } from "@diffwise/types";
import type { ChangeEvent } from "postgres-lib";

export const toChangeEventView = (event: ChangeEvent): ChangeEventView => ({
  id: event.id,
  monitorId: event.monitorId,
  url: event.url,
  summary: event.summary,
  importance: event.importance,
  confidence: event.confidence,
  stage: event.stage,
  changes: event.changes,
  detectedAt: event.detectedAt.toISOString(),
});
