import { createEngine, FunnelRecorder } from "engine";
import { config } from "postgres-lib";
import { logger } from "utils";
import { engineConfig } from "./config";
import { configureDatabase } from "./config/database";
import { deliveryHttpClient } from "./config/http";
import { createPostgresStore } from "./store/postgres.store";
import { createDeliveryWorker } from "./workers/delivery.worker";

const start = async (): Promise<void> => {
  await configureDatabase();
  const store = createPostgresStore();
  const engine = createEngine({ store, config: engineConfig, logger });
  const deliveryStats = new FunnelRecorder(store);
  const deliveries = createDeliveryWorker(deliveryStats);

  engine.start();
  deliveries.start();
  const statsTimer = setInterval(
    () => deliveryStats.flush().catch((error: unknown) => logger.error({ err: error }, "delivery stats flush failed")),
    engineConfig.stats.flushIntervalMs,
  );
  logger.info({ llm: engineConfig.llm.enabled, concurrency: engineConfig.checks.concurrency }, "worker started");

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, "worker shutting down");
    const forceExit = setTimeout(() => process.exit(1), 60_000);
    forceExit.unref();
    clearInterval(statsTimer);
    await Promise.allSettled([engine.stop(), deliveries.stop()]);
    await deliveryStats.flush().catch(() => undefined);
    await deliveryHttpClient.close();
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
