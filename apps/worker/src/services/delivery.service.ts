import { type FunnelRecorder, monitorScope } from "engine";
import { Delivery, pgService, rowsOf } from "postgres-lib";
import { logger, signWebhook, WEBHOOK_SIGNATURE_HEADER, withJitter } from "utils";
import { workerConfig } from "@/config";
import { deliveryHttpClient } from "@/config/http";
import { monitorService } from "./monitor.service";

const BASE_RETRY_SEC = 30;
const MAX_RETRY_SEC = 6 * 60 * 60;
const LEASE_SEC = 120;

export const deliveryService = (stats: FunnelRecorder) => {
  const getRepository = () => pgService.createServiceLib(Delivery);

  const claimDue = async (limit: number): Promise<Delivery[]> => {
    const result = await getRepository().query(
      `with due as (
         select id from deliveries
         where status = 'pending' and "nextAttemptAt" <= now()
           and ("leaseUntil" is null or "leaseUntil" < now())
         order by "nextAttemptAt"
         limit $1
         for update skip locked
       ), claimed as (
         update deliveries set "leaseUntil" = now() + make_interval(secs => $2)
         from due where deliveries.id = due.id
         returning deliveries.*
       )
       select * from claimed`,
      [limit, LEASE_SEC],
    );
    return rowsOf<Delivery>(result);
  };

  const markFailed = async (delivery: Delivery, status: number | null, error: string): Promise<void> => {
    stats.increment("webhooks_failed", monitorScope(null, delivery.monitorId));
    await getRepository().update(delivery.id, {
      status: "failed",
      attempts: delivery.attempts + 1,
      lastStatus: status,
      lastError: error.slice(0, 500),
      leaseUntil: null,
    });
  };

  const scheduleRetry = async (delivery: Delivery, status: number | null, error: string): Promise<void> => {
    const attempts = delivery.attempts + 1;
    if (attempts >= workerConfig.delivery.maxAttempts) {
      await markFailed(delivery, status, error);
      return;
    }
    const delaySec = Math.min(MAX_RETRY_SEC, BASE_RETRY_SEC * 2 ** attempts);
    await getRepository().update(delivery.id, {
      attempts,
      lastStatus: status,
      lastError: error.slice(0, 500),
      nextAttemptAt: new Date(Date.now() + withJitter(delaySec, 0.2) * 1000),
      leaseUntil: null,
    });
  };

  const send = async (delivery: Delivery): Promise<void> => {
    const target = await monitorService().getWebhookTarget(delivery.monitorId);
    if (!target || target.status === "deleted") {
      await markFailed(delivery, null, "Monitor no longer exists");
      return;
    }
    const body = JSON.stringify(delivery.payload);
    const timestamp = Math.floor(Date.now() / 1000);
    try {
      const response = await deliveryHttpClient.postJson(
        delivery.url,
        body,
        {
          [WEBHOOK_SIGNATURE_HEADER]: signWebhook(target.webhookSecret, timestamp, body),
          "tripwire-event-id": delivery.eventId,
          "tripwire-delivery-attempt": String(delivery.attempts + 1),
        },
        workerConfig.delivery.timeoutMs,
      );
      if (response.status >= 200 && response.status < 300) {
        stats.increment("webhooks_delivered", monitorScope(null, delivery.monitorId));
        await getRepository().update(delivery.id, {
          status: "succeeded",
          attempts: delivery.attempts + 1,
          lastStatus: response.status,
          lastError: null,
          deliveredAt: new Date(),
          leaseUntil: null,
        });
        return;
      }
      if (response.status === 410) {
        await markFailed(delivery, response.status, "Endpoint returned 410 Gone");
        return;
      }
      await scheduleRetry(delivery, response.status, `Endpoint returned ${response.status}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Delivery failed";
      logger.warn({ deliveryId: delivery.id, err: message }, "webhook delivery failed");
      await scheduleRetry(delivery, null, message);
    }
  };

  return { claimDue, send };
};
