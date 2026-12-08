import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { DiffwiseBackend } from "./backend";

export type { CreateMonitorInput, DiffwiseBackend } from "./backend";

export interface ToolError extends Error {
  status?: number;
}

const respond = async (work: () => Promise<unknown>): Promise<CallToolResult> => {
  try {
    const result = await work();
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (error) {
    const status = (error as ToolError | undefined)?.status;
    const base = error instanceof Error ? error.message : "Request failed";
    const message = status ? `${base} (HTTP ${status})` : base;
    return { isError: true, content: [{ type: "text", text: message }] };
  }
};

export const registerTools = (server: McpServer, client: DiffwiseBackend): void => {
  server.registerTool(
    "create_monitor",
    {
      title: "Create monitor",
      description:
        "Start watching a web page for changes that match a plain-language goal, for example 'pricing changes' or 'new job openings for engineers'. The first check records a baseline; later checks raise events only for changes relevant to the goal. Returns the monitor and a webhook signing secret that is shown only once.",
      inputSchema: {
        url: z.string().url().describe("Public http or https URL of the page to watch"),
        goal: z.string().min(3).max(1000).describe("What kind of change should trigger an alert"),
        webhookUrl: z.string().url().optional().describe("Optional HTTPS endpoint that receives signed change events"),
        maxIntervalSec: z.number().int().min(60).optional().describe("Optional upper bound on seconds between checks"),
      },
    },
    (args) => respond(() => client.createMonitor(args)),
  );

  server.registerTool(
    "list_monitors",
    {
      title: "List monitors",
      description: "List monitors on this account, newest first. Pass nextCursor from a previous call to page through results.",
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional(),
        cursor: z.string().optional(),
      },
    },
    ({ limit, cursor }) => respond(() => client.listMonitors(limit, cursor)),
  );

  server.registerTool(
    "get_monitor_events",
    {
      title: "Get monitor events",
      description: "List change events detected for one monitor, newest first, each with a summary and the changed text.",
      inputSchema: {
        monitorId: z.string().min(1),
        limit: z.number().int().min(1).max(100).optional(),
        cursor: z.string().optional(),
      },
    },
    ({ monitorId, limit, cursor }) => respond(() => client.listMonitorEvents(monitorId, limit, cursor)),
  );

  server.registerTool(
    "poll_events",
    {
      title: "Poll new events",
      description:
        "Return change events across all monitors that arrived after a cursor, oldest first. Store the returned nextCursor and pass it as 'after' on the next call to receive only new events.",
      inputSchema: {
        after: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
    },
    ({ after, limit }) => respond(() => client.listEventsSince(after, limit)),
  );

  server.registerTool(
    "set_monitor_status",
    {
      title: "Pause or resume monitor",
      description: "Pause a monitor to stop checks, or resume a paused monitor.",
      inputSchema: {
        monitorId: z.string().min(1),
        status: z.enum(["active", "paused"]),
      },
    },
    ({ monitorId, status }) => respond(() => client.setMonitorStatus(monitorId, status)),
  );

  server.registerTool(
    "delete_monitor",
    {
      title: "Delete monitor",
      description: "Permanently stop and delete a monitor. Its past events are kept.",
      inputSchema: { monitorId: z.string().min(1) },
      annotations: { destructiveHint: true },
    },
    ({ monitorId }) => respond(() => client.deleteMonitor(monitorId)),
  );

  server.registerTool(
    "get_funnel_stats",
    {
      title: "Get funnel stats",
      description: "Show how many checks ran and how few of them reached an LLM, plus total LLM spend, over the last N days.",
      inputSchema: { days: z.number().int().min(1).max(90).optional() },
      annotations: { readOnlyHint: true },
    },
    ({ days }) => respond(() => client.getFunnel(days)),
  );
};
