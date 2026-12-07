import type {
  ApiEnvelope,
  ChangeEventView,
  CreatedMonitorView,
  CursorPage,
  MonitorView,
  StatsView,
} from "@tripwire/types";
import type { McpConfig } from "@/config";

export class TripwireApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TripwireApiError";
  }
}

export interface CreateMonitorInput {
  url: string;
  goal: string;
  webhookUrl?: string;
  maxIntervalSec?: number;
}

const query = (params: Record<string, string | number | undefined>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export class TripwireClient {
  constructor(private readonly config: McpConfig) {}

  createMonitor(input: CreateMonitorInput): Promise<CreatedMonitorView> {
    return this.request("POST", "/v1/monitors", input);
  }

  listMonitors(limit?: number, cursor?: string): Promise<CursorPage<MonitorView>> {
    return this.request("GET", `/v1/monitors${query({ limit, cursor })}`);
  }

  setMonitorStatus(id: string, status: "active" | "paused"): Promise<MonitorView> {
    return this.request("PATCH", `/v1/monitors/${encodeURIComponent(id)}`, { status });
  }

  deleteMonitor(id: string): Promise<{ id: string; deleted: boolean }> {
    return this.request("DELETE", `/v1/monitors/${encodeURIComponent(id)}`);
  }

  listMonitorEvents(id: string, limit?: number, cursor?: string): Promise<CursorPage<ChangeEventView>> {
    return this.request("GET", `/v1/monitors/${encodeURIComponent(id)}/events${query({ limit, cursor })}`);
  }

  listEventsSince(after?: string, limit?: number): Promise<CursorPage<ChangeEventView>> {
    return this.request("GET", `/v1/events${query({ after, limit })}`);
  }

  getFunnel(days?: number): Promise<StatsView> {
    return this.request("GET", `/v1/stats/funnel${query({ days })}`);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.config.apiUrl}${path}`, {
      method,
      headers: {
        "x-api-key": this.config.apiKey,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });
    const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!envelope) throw new TripwireApiError(`Tripwire API returned ${response.status}`, response.status);
    if (envelope.status === "error") throw new TripwireApiError(envelope.data.message, response.status);
    return envelope.data;
  }
}
