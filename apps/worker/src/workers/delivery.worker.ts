import type { Delivery } from "postgres-lib";
import { workerConfig } from "@/config";
import { deliveryService } from "@/services/delivery.service";
import { PollLoop } from "./poll-loop";

export const createDeliveryWorker = (): PollLoop<Delivery> =>
  new PollLoop<Delivery>({
    name: "deliveries",
    concurrency: workerConfig.delivery.concurrency,
    pollIntervalMs: workerConfig.checks.pollIntervalMs,
    claim: (limit) => deliveryService().claimDue(limit),
    handle: (delivery) => deliveryService().send(delivery),
    describe: (delivery) => ({ deliveryId: delivery.id }),
  });
