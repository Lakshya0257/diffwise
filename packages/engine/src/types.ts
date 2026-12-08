import type {
  Block,
  ChangeObservation,
  EventChanges,
  FunnelMetric,
  GoalSpec,
  Importance,
  NoiseState,
  RelevanceStage,
  Verdict,
} from "@tripwire/types";

export type PageStatus = "active" | "failed";

export interface PageState {
  id: string;
  url: string;
  host: string;
  maxIntervalSec: number | null;
  etag: string | null;
  lastModified: string | null;
  fingerprint: string | null;
  blocks: Block[] | null;
  noise: NoiseState;
  observations: ChangeObservation[];
  consecutiveFailures: number;
  lastCheckedAt: Date | null;
}

export interface PageUpdate {
  status?: PageStatus;
  nextCheckAt?: Date;
  etag?: string | null;
  lastModified?: string | null;
  fingerprint?: string | null;
  blocks?: Block[];
  noise?: NoiseState;
  observations?: ChangeObservation[];
  changeRate?: number;
  consecutiveFailures?: number;
  lastCheckedAt?: Date;
  lastChangedAt?: Date;
  lastError?: string | null;
}

export interface MonitorRecord {
  id: string;
  goal: string;
  goalSpec: GoalSpec;
  goalHash: string;
  webhookUrl: string | null;
}

export interface NewEvent {
  monitor: MonitorRecord;
  page: Pick<PageState, "id" | "url">;
  summary: string;
  importance: Importance;
  confidence: number;
  stage: RelevanceStage;
  changes: EventChanges;
}

export interface EventRecord {
  id: string;
  monitorId: string;
  pageId: string;
  url: string;
  summary: string;
  importance: Importance;
  confidence: number;
  stage: RelevanceStage;
  changes: EventChanges;
  detectedAt: Date;
}

export interface StatScope {
  pageId: string | null;
  monitorId: string | null;
}

export interface StatEntry extends StatScope {
  metric: FunnelMetric;
  value: number;
}

export interface EngineStore {
  claimDuePages(limit: number, leaseSec: number): Promise<PageState[]>;
  updatePage(id: string, update: PageUpdate): Promise<void>;
  activeMonitorsForPage(pageId: string): Promise<MonitorRecord[]>;
  getVerdict(key: string): Promise<Verdict | null>;
  putVerdict(key: string, verdict: Verdict): Promise<void>;
  pruneVerdicts(olderThanDays: number): Promise<void>;
  recordEvent(event: NewEvent): Promise<EventRecord>;
  incrementStats(entries: StatEntry[]): Promise<void>;
}

export interface EngineLogger {
  debug(payload: object, message: string): void;
  info(payload: object, message: string): void;
  warn(payload: object, message: string): void;
  error(payload: object, message: string): void;
}

export type CheckOutcomeKind = "baselined" | "unchanged" | "noise_only" | "not_modified" | "changed" | "failed" | "deferred";

export interface CheckReport {
  page: Pick<PageState, "id" | "url">;
  kind: CheckOutcomeKind;
  alerts?: number;
  learnedNoise?: number;
  error?: string;
  nextCheckAt?: Date;
}

export interface EngineHooks {
  onEvent?: (event: EventRecord, monitor: MonitorRecord) => void | Promise<void>;
  onCheck?: (report: CheckReport) => void;
}

export interface EngineConfig {
  llm: {
    enabled: boolean;
    judgeModel: string;
    escalationModel: string;
    escalationThreshold: number;
  };
  fetch: {
    timeoutMs: number;
    maxBytes: number;
    userAgent: string;
    allowPrivateNetworks: boolean;
    hostMinIntervalMs: number;
    probeDelayMs: number;
  };
  checks: {
    concurrency: number;
    pollIntervalMs: number;
    leaseSec: number;
    failureLimit: number;
  };
  schedule: {
    minIntervalSec: number;
    maxIntervalSec: number;
    targetChangeProbability: number;
  };
  stats: { flushIntervalMs: number };
  verdictCacheDays: number;
}
