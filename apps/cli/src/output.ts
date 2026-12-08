import { styleText } from "node:util";
import type { ChangeEventView, MonitorView, StatsView } from "@diffwise/types";

type Style = Parameters<typeof styleText>[0];

const colorEnabled = process.stdout.isTTY && !process.env.NO_COLOR;

export const paint = (style: Style, text: string): string => (colorEnabled ? styleText(style, text) : text);

const IMPORTANCE_STYLE: Record<ChangeEventView["importance"], Style> = {
  high: ["bold", "red"],
  medium: ["bold", "yellow"],
  low: "cyan",
};

const STAGE_LABEL: Record<ChangeEventView["stage"], string> = {
  lexical: "keyword match",
  cache: "cached verdict",
  judge: "judge model",
  escalation: "escalation model",
  fallback: "keyword rules",
};

const hostOf = (url: string): string => {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
};

const time = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const relative = (iso: string | null): string => {
  if (!iso) return "never";
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const value = abs < 60 ? `${abs}s` : abs < 3600 ? `${Math.round(abs / 60)}m` : abs < 86_400 ? `${Math.round(abs / 3600)}h` : `${Math.round(abs / 86_400)}d`;
  return seconds < 0 ? `${value} ago` : `in ${value}`;
};

const truncate = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export const writeLine = (line = ""): void => {
  process.stdout.write(`${line}\n`);
};

export const writeJson = (value: unknown): void => {
  process.stdout.write(`${JSON.stringify(value)}\n`);
};

export const formatEvent = (event: ChangeEventView, goal?: string): string => {
  const lines = [
    `${paint(IMPORTANCE_STYLE[event.importance], "●")} ${paint("dim", time(event.detectedAt))}  ${paint("bold", hostOf(event.url))}  ${paint(IMPORTANCE_STYLE[event.importance], event.importance)}`,
    `  ${event.summary}`,
  ];
  if (goal) lines.push(paint("dim", `  goal: ${goal}`));
  const rows = [
    ...event.changes.modified.map((change) => ({ heading: change.heading, text: `${paint(["red", "strikethrough"], truncate(change.before, 80))} ${paint("dim", "→")} ${paint("green", truncate(change.after, 80))}` })),
    ...event.changes.added.map((change) => ({ heading: change.heading, text: paint("green", `+ ${truncate(change.text, 120)}`) })),
    ...event.changes.removed.map((change) => ({ heading: change.heading, text: paint("red", `- ${truncate(change.text, 120)}`) })),
  ];
  for (const row of rows.slice(0, 5)) {
    lines.push(`  ${row.heading ? `${paint("dim", truncate(row.heading, 40))}  ` : ""}${row.text}`);
  }
  if (rows.length > 5) lines.push(paint("dim", `  … ${rows.length - 5} more changes`));
  lines.push(paint("dim", `  decided by ${STAGE_LABEL[event.stage]} · confidence ${Math.round(event.confidence * 100)}%`));
  return lines.join("\n");
};

export const formatMonitor = (monitor: MonitorView): string => {
  const dot = monitor.status === "active" ? paint("green", "●") : paint("yellow", "○");
  const next = monitor.status === "active" ? `next ${relative(monitor.nextCheckAt)}` : "paused";
  return [
    `${dot} ${paint("bold", monitor.id.slice(0, 8))}  ${hostOf(monitor.url)}  ${paint("dim", monitor.mode === "any" ? "any change" : "targeted")}`,
    `  ${monitor.goal}`,
    paint("dim", `  checked ${relative(monitor.lastCheckedAt)} · ${next}${monitor.webhookUrl ? " · webhook" : ""}`),
  ].join("\n");
};

export const formatStats = (stats: StatsView): string => {
  const f = stats.funnel;
  const stages: Array<[string, number]> = [
    ["Checks", f.checks],
    ["Bytes changed", f.changed + f.noise_only],
    ["Real changes", f.changed],
    ["Goal match", f.matched_changes],
    ["Sent to a model", f.judged_changes],
    ["Alerted", f.alerted_changes],
  ];
  const max = Math.max(1, f.checks);
  const width = 28;
  const lines = stages.map(([label, value]) => {
    const filled = value > 0 ? Math.max(1, Math.round((Math.log10(value + 1) / Math.log10(max + 1)) * width)) : 0;
    return `  ${label.padEnd(16)} ${paint("green", "█".repeat(filled))}${paint("dim", "░".repeat(width - filled))} ${String(value).padStart(7)}`;
  });
  const skipped = f.checks > 0 ? (1 - stats.llmCallRate) * 100 : 0;
  lines.push("");
  lines.push(`  ${paint("bold", `${skipped.toFixed(1)}%`)} of checks never touched an LLM · ${f.judge_calls + f.escalations} model calls · $${stats.llmCostUsd.toFixed(4)} spent`);
  return [paint("bold", `Last ${stats.days} day${stats.days === 1 ? "" : "s"}`), ...lines].join("\n");
};
