import { useCallback, useState } from "react";
import type { Connection } from "@/api/client";

const STORAGE_KEY = "tripwire.connection";

const read = (): Connection | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Connection>;
    return typeof parsed.apiKey === "string" && typeof parsed.baseUrl === "string" ? { apiKey: parsed.apiKey, baseUrl: parsed.baseUrl } : null;
  } catch {
    return null;
  }
};

export const useConnection = () => {
  const [connection, setConnection] = useState<Connection | null>(read);

  const connect = useCallback((next: Connection) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setConnection(next);
  }, []);

  const disconnect = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setConnection(null);
  }, []);

  return { connection, connect, disconnect };
};
