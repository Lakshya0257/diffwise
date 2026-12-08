import type { CreatedMonitorView } from "@tripwire/types";
import { formatMonitor, formatStats, paint, writeJson, writeLine } from "@/output";
import { parseDuration, type Runtime } from "@/runtime";

export interface AddInput {
  url: string;
  goal: string;
  webhook?: string;
  every?: string;
}

export const addMonitor = async (runtime: Runtime, input: AddInput): Promise<CreatedMonitorView> => {
  if (!runtime.options.json && runtime.settings.llmEnabled) writeLine(paint("dim", "compiling goal…"));
  const monitor = await runtime.backend.createMonitor({
    url: input.url,
    goal: input.goal,
    ...(input.webhook ? { webhookUrl: input.webhook } : {}),
    ...(input.every ? { maxIntervalSec: parseDuration(input.every) } : {}),
  });
  if (runtime.options.json) {
    writeJson(monitor);
    return monitor;
  }
  writeLine(formatMonitor(monitor));
  if (monitor.webhookUrl) writeLine(paint("dim", `  webhook secret ${monitor.webhookSecret}`));
  return monitor;
};

export const listMonitors = async (runtime: Runtime): Promise<void> => {
  const page = await runtime.backend.listMonitors();
  if (runtime.options.json) {
    writeJson(page.items);
    return;
  }
  if (page.items.length === 0) {
    writeLine('No monitors yet. Add one with: tripwire add <url> --goal "what matters"');
    return;
  }
  writeLine(page.items.map(formatMonitor).join("\n\n"));
};

export const removeMonitor = async (runtime: Runtime, id: string): Promise<void> => {
  const result = await runtime.backend.deleteMonitor(id);
  if (runtime.options.json) writeJson(result);
  else writeLine(`Removed monitor ${result.id.slice(0, 8)}`);
};

export const setStatus = async (runtime: Runtime, id: string, status: "active" | "paused"): Promise<void> => {
  const monitor = await runtime.backend.setMonitorStatus(id, status);
  if (runtime.options.json) writeJson(monitor);
  else writeLine(formatMonitor(monitor));
};

export const showStats = async (runtime: Runtime, days: number): Promise<void> => {
  const stats = await runtime.backend.getFunnel(days);
  if (runtime.options.json) writeJson(stats);
  else writeLine(formatStats(stats));
};
