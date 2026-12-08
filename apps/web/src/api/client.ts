import type {
  ApiEnvelope,
  ChangeEventView,
  CreatedMonitorView,
  CursorPage,
  MonitorView,
  StatsView,
} from "@diffwise/types";

export interface Connection {
  baseUrl: string;
  apiKey: string;
}

export interface CreateMonitorInput {
  url: string;
  goal: string;
  webhookUrl?: string;
  maxIntervalSec?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const toQuery = (params: Record<string, string | number | undefined | null>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const createClient = (connection: Connection) => {
  const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(`${connection.baseUrl.replace(/\/$/, "")}${path}`, {
        method,
        headers: {
          "x-api-key": connection.apiKey,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("Cannot reach the Diffwise API", 0);
    }
    const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!envelope) throw new ApiError(`Unexpected response (${response.status})`, response.status);
    if (envelope.status === "error") throw new ApiError(envelope.data.message, response.status);
    return envelope.data;
  };

  return {
    listMonitors: (cursor?: string | null) => request<CursorPage<MonitorView>>("GET", `/v1/monitors${toQuery({ limit: 100, cursor })}`),
    createMonitor: (input: CreateMonitorInput) => request<CreatedMonitorView>("POST", "/v1/monitors", input),
    setStatus: (id: string, status: "active" | "paused") => request<MonitorView>("PATCH", `/v1/monitors/${id}`, { status }),
    deleteMonitor: (id: string) => request<{ id: string; deleted: boolean }>("DELETE", `/v1/monitors/${id}`),
    monitorEvents: (id: string) => request<CursorPage<ChangeEventView>>("GET", `/v1/monitors/${id}/events${toQuery({ limit: 50 })}`),
    eventsSince: (after: string | null) => request<CursorPage<ChangeEventView>>("GET", `/v1/events${toQuery({ after, limit: 100 })}`),
    funnel: (days: number) => request<StatsView>("GET", `/v1/stats/funnel${toQuery({ days })}`),
  };
};

export type DiffwiseClient = ReturnType<typeof createClient>;
