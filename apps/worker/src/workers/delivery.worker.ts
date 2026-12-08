import { type FunnelRecorder, PollLoop } from "engine";
import type { Delivery } from "postgres-lib";
import { logger } from "utils";
import { workerConfig } from "@/config";
import { deliveryService } from "@/services/delivery.service";

export const createDeliveryWorker = (stats: FunnelRecorder): PollLoop<Delivery> => {
  const deliveries = deliveryService(stats);
  return new PollLoop<Delivery>({
    name: "deliveries",
    concurrency: workerConfig.delivery.concurrency,
    pollIntervalMs: workerConfig.delivery.pollIntervalMs,
    claim: (limit) => deliveries.claimDue(limit),
    handle: (delivery) => deliveries.send(delivery),
    describe: (delivery) => ({ deliveryId: delivery.id }),
    logger,
  });
};
