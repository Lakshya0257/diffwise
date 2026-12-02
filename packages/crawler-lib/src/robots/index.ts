import robotsParser from "robots-parser";
import type { HttpClient } from "../http";

type Robot = ReturnType<typeof robotsParser>;

interface CacheEntry {
  robot: Robot | null;
  disallowAll: boolean;
  expiresAt: number;
}

export interface RobotsDecision {
  allowed: boolean;
  crawlDelayMs: number;
}

export interface RobotsPolicyOptions {
  userAgent: string;
  ttlMs?: number;
  errorTtlMs?: number;
  maxEntries?: number;
}

const ROBOTS_MAX_BYTES = 512 * 1024;

export class RobotsPolicy {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<CacheEntry>>();
  private readonly ttlMs: number;
  private readonly errorTtlMs: number;
  private readonly maxEntries: number;

  constructor(
    private readonly client: HttpClient,
    private readonly options: RobotsPolicyOptions,
  ) {
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
    this.errorTtlMs = options.errorTtlMs ?? 60 * 60 * 1000;
    this.maxEntries = options.maxEntries ?? 10_000;
  }

  async check(url: string): Promise<RobotsDecision> {
    const entry = await this.entryFor(new URL(url).origin);
    if (entry.disallowAll) return { allowed: false, crawlDelayMs: 0 };
    if (!entry.robot) return { allowed: true, crawlDelayMs: 0 };
    const allowed = entry.robot.isAllowed(url, this.options.userAgent) ?? true;
    const delaySec = entry.robot.getCrawlDelay(this.options.userAgent) ?? 0;
    return { allowed, crawlDelayMs: Math.min(delaySec, 60) * 1000 };
  }

  private async entryFor(origin: string): Promise<CacheEntry> {
    const cached = this.cache.get(origin);
    if (cached && cached.expiresAt > Date.now()) return cached;
    const pending = this.inflight.get(origin);
    if (pending) return pending;
    const load = this.load(origin).finally(() => this.inflight.delete(origin));
    this.inflight.set(origin, load);
    return load;
  }

  private async load(origin: string): Promise<CacheEntry> {
    const robotsUrl = `${origin}/robots.txt`;
    let entry: CacheEntry;
    try {
      const response = await this.client.getText(robotsUrl, {}, ROBOTS_MAX_BYTES);
      if (response.status >= 200 && response.status < 300) {
        entry = { robot: robotsParser(robotsUrl, response.body), disallowAll: false, expiresAt: Date.now() + this.ttlMs };
      } else if (response.status >= 400 && response.status < 500) {
        entry = { robot: null, disallowAll: false, expiresAt: Date.now() + this.ttlMs };
      } else {
        entry = { robot: null, disallowAll: true, expiresAt: Date.now() + this.errorTtlMs };
      }
    } catch {
      entry = { robot: null, disallowAll: false, expiresAt: Date.now() + this.errorTtlMs };
    }
    this.remember(origin, entry);
    return entry;
  }

  private remember(origin: string, entry: CacheEntry): void {
    if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(origin, entry);
  }
}
