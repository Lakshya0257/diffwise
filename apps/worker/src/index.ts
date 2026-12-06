import { config } from "postgres-lib";
import { logger } from "utils";
import { workerConfig } from "./config";
import { configureDatabase } from "./config/database";
import { httpClient } from "./config/http";
import { statsService } from "./services/stats.service";
import { verdictCacheService } from "./services/verdict-cache.service";
import { createCheckWorker } from "./workers/check.worker";
import { createDeliveryWorker } from "./workers/delivery.worker";

const VERDICT_CACHE_TTL_DAYS = 30;
const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;

const start = async (): Promise<void> => {
  await configureDatabase();
  logger.info({ llm: workerConfig.llm.enabled, concurrency: workerConfig.checks.concurrency }, "worker started");

  const checks = createCheckWorker();
  const deliveries = createDeliveryWorker();
  checks.start();
  deliveries.start();

  const flushStats = () => statsService().flush().catch((error: unknown) => logger.error({ err: error }, "stats flush failed"));
  const statsTimer = setInterval(flushStats, workerConfig.stats.flushIntervalMs);
  const maintenanceTimer = setInterval(
    () => verdictCacheService().pruneOlderThan(VERDICT_CACHE_TTL_DAYS).catch((error: unknown) => logger.error({ err: error }, "cache prune failed")),
    MAINTENANCE_INTERVAL_MS,
  );

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, "worker shutting down");
    const forceExit = setTimeout(() => process.exit(1), 60_000);
    forceExit.unref();
    clearInterval(statsTimer);
    clearInterval(maintenanceTimer);
    await Promise.allSettled([checks.stop(), deliveries.stop()]);
    await flushStats();
    await httpClient.close();
    await config.disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
};

start().catch((error: unknown) => {
  logger.fatal({ err: error }, "worker failed to start");
  process.exit(1);
});
