import type { EventChanges } from "./events";
import type { Importance, RelevanceStage } from "./relevance";
import type { FunnelSnapshot } from "./stats";

export type MonitorStatus = "active" | "paused" | "deleted";

export interface MonitorSpecView {
  keywords: string[];
  patterns: string[];
  sections: string[];
}

export interface MonitorView {
  id: string;
  url: string;
  goal: string;
  mode: "any" | "targeted";
  spec: MonitorSpecView;
  eventCount: number;
  lastEventAt: string | null;
  meanChangeIntervalSec: number | null;
  lastError: string | null;
  status: MonitorStatus;
  webhookUrl: string | null;
  maxIntervalSec: number | null;
  createdAt: string;
  updatedAt: string;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
}

export interface CreatedMonitorView extends MonitorView {
  webhookSecret: string;
}

export interface ChangeEventView {
  id: string;
  monitorId: string;
  url: string;
  summary: string;
  importance: Importance;
  confidence: number;
  stage: RelevanceStage;
  changes: EventChanges;
  detectedAt: string;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface DailyPoint {
  day: string;
  checks: number;
  changes: number;
  modelCalls: number;
  alerts: number;
}

export interface StatsView {
  days: number;
  funnel: FunnelSnapshot;
  series: DailyPoint[];
  llmCostUsd: number;
  llmCallRate: number;
}

export interface ApiSuccess<T> {
  status: "success";
  data: T;
}

export interface ApiFailure {
  status: "error";
  data: { message: string };
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;
