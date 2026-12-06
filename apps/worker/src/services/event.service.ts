import type { RelevanceOutcome } from "@tripwire/types";
import { ChangeEvent, Delivery, type Monitor, type Page } from "postgres-lib";
import dataSource from "@/config/database";
import { describeDiff, toEventChanges, toWebhookPayload } from "@/utils/event-mapper";

export const eventService = () => {
  const recordEvent = async (monitor: Monitor, page: Pick<Page, "id" | "url">, outcome: RelevanceOutcome): Promise<ChangeEvent> =>
    dataSource.transaction(async (manager) => {
      const event = await manager.getRepository(ChangeEvent).save(
        manager.getRepository(ChangeEvent).create({
          monitorId: monitor.id,
          accountId: monitor.accountId,
          pageId: page.id,
          url: page.url,
          summary: outcome.verdict.summary || describeDiff(outcome.matchedDiff),
          importance: outcome.verdict.importance,
          confidence: outcome.verdict.confidence,
          stage: outcome.stage,
          changes: toEventChanges(outcome.matchedDiff),
        }),
      );
      if (monitor.webhookUrl) {
        await manager.getRepository(Delivery).save(
          manager.getRepository(Delivery).create({
            eventId: event.id,
            monitorId: monitor.id,
            url: monitor.webhookUrl,
            payload: toWebhookPayload(event, monitor),
          }),
        );
      }
      return event;
    });

  return { recordEvent };
};
