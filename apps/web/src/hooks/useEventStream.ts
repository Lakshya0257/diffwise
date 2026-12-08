import type { ChangeEventView } from "@tripwire/types";
import { useCallback, useRef, useState } from "react";
import type { TripwireClient } from "@/api/client";
import { usePolling } from "./usePolling";

const MAX_EVENTS = 300;
const CATCH_UP_PAGES = 20;

export const useEventStream = (client: TripwireClient, intervalMs = 3000) => {
  const [events, setEvents] = useState<ChangeEventView[]>([]);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const primedRef = useRef(false);

  const pull = useCallback(async () => {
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
      setEvents((current) => [...arrived.reverse(), ...current].slice(0, MAX_EVENTS));
      if (primedRef.current) setFreshIds(new Set(arrived.map((event) => event.id)));
      primedRef.current = true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load events");
    }
  }, [client]);

  usePolling(pull, intervalMs, [client]);

  return { events, freshIds, error };
};
