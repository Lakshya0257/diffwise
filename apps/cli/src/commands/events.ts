import { sleep } from "utils";
import { formatEvent, writeJson, writeLine } from "@/output";
import type { Runtime } from "@/runtime";
import { toEventView } from "@/store/sqlite.store";

export interface EventsOptions {
  monitor?: string;
  limit: number;
  follow: boolean;
}

export const showEvents = async (runtime: Runtime, options: EventsOptions): Promise<void> => {
  const { store, backend } = runtime;
  const monitorId = options.monitor ? backend.resolveMonitor(options.monitor).id : undefined;
  const goals = new Map(store.listMonitors().map((monitor) => [monitor.id, monitor.goal]));
  const print = (events: ReturnType<typeof store.listEventsAfter>) => {
    for (const event of events) {
      const view = toEventView(event);
      if (runtime.options.json) writeJson(view);
      else writeLine(`${formatEvent(view, goals.get(event.monitorId))}\n`);
    }
  };

  const recent = store.listEventsBefore(Number.MAX_SAFE_INTEGER, options.limit, monitorId).reverse();
  print(recent);
  if (!options.follow) {
    if (recent.length === 0 && !runtime.options.json) writeLine("No events yet.");
    return;
  }

  let cursor = recent[recent.length - 1]?.seq ?? store.latestEventSeq();
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  while (!controller.signal.aborted) {
    const next = store.listEventsAfter(cursor, 100, monitorId);
    print(next);
    cursor = next[next.length - 1]?.seq ?? cursor;
    await sleep(1000, controller.signal);
  }
  store.close();
};
