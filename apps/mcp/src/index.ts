import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { TripwireClient } from "./client/tripwire.client";
import { loadMcpConfig } from "./config";
import { registerTools } from "mcp-tools";

const main = async (): Promise<void> => {
  const config = loadMcpConfig();
  const server = new McpServer({ name: "tripwire", version: "0.1.0" });
  registerTools(server, new TripwireClient(config));
  await server.connect(new StdioServerTransport());
};

main().catch((error: unknown) => {
  process.stderr.write(`tripwire-mcp failed to start: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
