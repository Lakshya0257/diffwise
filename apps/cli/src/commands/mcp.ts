import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createEngine, toWebhookPayload } from "engine";
import { registerTools } from "mcp-tools";
import { createCliLogger } from "@/logger";
import { deliverWebhook } from "@/notify";
import type { Runtime } from "@/runtime";

export const serveMcp = async (runtime: Runtime, version: string): Promise<void> => {
  const { store, backend, settings } = runtime;
  const engine = createEngine({
    store,
    config: settings.engine,
    logger: createCliLogger(false),
    hooks: {
      onEvent: async (event, monitor) => {
        if (!monitor.webhookUrl) return;
        const local = backend.resolveMonitor(monitor.id);
        await deliverWebhook(engine.httpClient, monitor.webhookUrl, local.webhookSecret, toWebhookPayload(event, monitor));
      },
    },
  });

  const server = new McpServer(
    { name: "diffwise", version },
    {
      instructions:
        "Diffwise watches web pages for changes that match a goal. Create monitors with create_monitor, then call poll_events with the last nextCursor to receive new relevant changes. Checks run in the background while this server is running.",
    },
  );
  registerTools(server, backend);
  engine.start();
  await server.connect(new StdioServerTransport());

  const shutdown = async () => {
    await engine.stop();
    store.close();
    process.exit(0);
  };
  process.stdin.once("close", () => void shutdown());
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
};
