import type { ChangeEventView } from "@diffwise/types";
import { useCallback, useRef, useState } from "react";
import type { DiffwiseClient } from "@/api/client";
import { usePolling } from "./usePolling";

const MAX_EVENTS = 300;
const CATCH_UP_PAGES = 20;

const merge = (current: ChangeEventView[], arrived: ChangeEventView[]): ChangeEventView[] => {
  const byId = new Map(current.map((event) => [event.id, event]));
  for (const event of arrived) byId.set(event.id, event);
  return [...byId.values()]
    .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt) || b.id.localeCompare(a.id))
    .slice(0, MAX_EVENTS);
};

export const useEventStream = (client: DiffwiseClient, intervalMs = 3000) => {
  const [events, setEvents] = useState<ChangeEventView[]>([]);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const primedRef = useRef(false);
  const inflightRef = useRef(false);

  const pull = useCallback(async () => {
    if (inflightRef.current) return;
    inflightRef.current = true;
    try {
      const arrived: ChangeEventView[] = [];
      for (let page = 0; page < CATCH_UP_PAGES; page++) {
        const result = await client.eventsSince(cursorRef.current);
        arrived.push(...result.items);
        cursorRef.current = result.nextCursor;
        if (result.items.length < 100) break;
      }
      setError(null);
      if (arrived.length === 0) {
        primedRef.current = true;
        return;
      }
      setEvents((current) => merge(current, arrived));
      if (primedRef.current) setFreshIds(new Set(arrived.map((event) => event.id)));
      primedRef.current = true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load events");
    } finally {
      inflightRef.current = false;
    }
  }, [client]);

  usePolling(pull, intervalMs, [client]);

  return { events, freshIds, error };
};
