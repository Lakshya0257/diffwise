import { HostRateLimiter, HttpClient, PageFetcher, RobotsPolicy } from "crawler-lib";
import { createChecker } from "./checker";
import { PollLoop } from "./poll-loop";
import { createRelevanceEvaluator } from "./relevance";
import { FunnelRecorder } from "./stats";
import type { EngineConfig, EngineHooks, EngineLogger, EngineStore, PageState } from "./types";

const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;

export interface EngineOptions {
  store: EngineStore;
  config: EngineConfig;
  logger: EngineLogger;
  hooks?: EngineHooks;
}

export interface Engine {
  start(): void;
  stop(): Promise<void>;
  checkOnce(page: PageState): Promise<void>;
  flushStats(): Promise<void>;
  readonly httpClient: HttpClient;
}

export const createEngine = ({ store, config, logger, hooks = {} }: EngineOptions): Engine => {
  const httpClient = new HttpClient({
    timeoutMs: config.fetch.timeoutMs,
    maxBytes: config.fetch.maxBytes,
    userAgent: config.fetch.userAgent,
    allowPrivateNetworks: config.fetch.allowPrivateNetworks,
  });
  const stats = new FunnelRecorder(store);
  const checker = createChecker({
    store,
    config,
    fetcher: new PageFetcher(httpClient),
    robots: new RobotsPolicy(httpClient, { userAgent: config.fetch.userAgent }),
    limiter: new HostRateLimiter(config.fetch.hostMinIntervalMs),
    relevance: createRelevanceEvaluator({ store, config: config.llm, stats, logger }),
    stats,
    logger,
    hooks,
  });
  const loop = new PollLoop<PageState>({
    name: "checks",
    concurrency: config.checks.concurrency,
    pollIntervalMs: config.checks.pollIntervalMs,
    claim: (limit) => store.claimDuePages(limit, config.checks.leaseSec),
    handle: (page) => checker.run(page),
    describe: (page) => ({ pageId: page.id, url: page.url }),
    logger,
  });

  const flushStats = () => stats.flush().catch((error: unknown) => logger.error({ err: error }, "stats flush failed"));
  let timers: NodeJS.Timeout[] = [];

  return {
    httpClient,
    start() {
      loop.start();
      timers = [
        setInterval(flushStats, config.stats.flushIntervalMs),
        setInterval(
          () => store.pruneVerdicts(config.verdictCacheDays).catch((error: unknown) => logger.error({ err: error }, "verdict prune failed")),
          MAINTENANCE_INTERVAL_MS,
        ),
      ];
      for (const timer of timers) timer.unref();
    },
    async stop() {
      for (const timer of timers) clearInterval(timer);
      await loop.stop();
      await flushStats();
      await httpClient.close();
    },
    checkOnce: (page) => checker.run(page),
    flushStats: async () => {
      await flushStats();
    },
  };
};
