import type { Importance, RelevanceStage } from "./relevance";

export interface EventChangeText {
  heading: string | null;
  text: string;
}

export interface EventChangeModified {
  heading: string | null;
  before: string;
  after: string;
}

export interface EventChanges {
  added: EventChangeText[];
  removed: EventChangeText[];
  modified: EventChangeModified[];
}

export interface WebhookPayload {
  id: string;
  type: "change.detected";
  createdAt: string;
  monitor: { id: string; goal: string };
  url: string;
  summary: string;
  importance: Importance;
  confidence: number;
  stage: RelevanceStage;
  changes: EventChanges;
}
