import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DiffwiseClient } from "./client/diffwise.client";
import { loadMcpConfig } from "./config";
import { registerTools } from "mcp-tools";

const main = async (): Promise<void> => {
  const config = loadMcpConfig();
  const server = new McpServer({ name: "diffwise", version: "0.1.0" });
  registerTools(server, new DiffwiseClient(config));
  await server.connect(new StdioServerTransport());
};

main().catch((error: unknown) => {
  process.stderr.write(`diffwise-mcp failed to start: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
