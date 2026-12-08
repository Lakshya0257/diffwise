import { type CheckReport, createEngine, toWebhookPayload } from "engine";
import { createCliLogger } from "@/logger";
import { deliverWebhook, runExecHook } from "@/notify";
import { formatEvent, paint, writeJson, writeLine } from "@/output";
import type { Runtime } from "@/runtime";
import { toEventView } from "@/store/sqlite.store";

export interface RunOptions {
  exec?: string;
  quiet: boolean;
}

const host = (url: string): string => {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
};

const until = (date: Date | undefined): string => {
  if (!date) return "";
  const seconds = Math.max(0, Math.round((date.getTime() - Date.now()) / 1000));
  return seconds < 90 ? `${seconds}s` : seconds < 5400 ? `${Math.round(seconds / 60)}m` : `${Math.round(seconds / 3600)}h`;
};

const describeCheck = (report: CheckReport): string | null => {
  const where = paint("dim", host(report.page.url));
  const next = report.nextCheckAt ? paint("dim", ` · next check in ${until(report.nextCheckAt)}`) : "";
  switch (report.kind) {
    case "baselined":
      return `${paint("green", "✓")} baseline ${where} ${paint("dim", `· ignoring ${report.learnedNoise ?? 0} noisy region${report.learnedNoise === 1 ? "" : "s"}`)}${next}`;
    case "noise_only":
      return `${paint("dim", "·")} ${paint("dim", "only noise changed")} ${where}${next}`;
    case "unchanged":
    case "not_modified":
      return `${paint("dim", "·")} ${paint("dim", "no change")} ${where}${next}`;
    case "changed":
      return report.alerts ? null : `${paint("dim", "·")} ${paint("dim", "changed, not relevant to any goal")} ${where}${next}`;
    case "failed":
      return `${paint("yellow", "!")} ${paint("yellow", "fetch failed")} ${where} ${paint("dim", report.error ?? "")}${next}`;
    case "deferred":
      return `${paint("yellow", "!")} ${paint("yellow", "model unavailable, will retry")} ${where} ${paint("dim", report.error ?? "")}`;
  }
};

export const runForeground = async (runtime: Runtime, options: RunOptions): Promise<void> => {
  const { settings, store, backend } = runtime;
  const json = runtime.options.json;
  const pending = new Set<Promise<unknown>>();
  const track = (task: Promise<unknown>) => {
    pending.add(task);
    void task.finally(() => pending.delete(task));
  };

  const engine = createEngine({
    store,
    config: settings.engine,
    logger: createCliLogger(runtime.options.verbose),
    hooks: {
      onCheck: (report) => {
        if (json || options.quiet) return;
        const line = describeCheck(report);
        if (line) writeLine(line);
      },
      onEvent: (event, monitor) => {
        const view = toEventView(event);
        if (json) writeJson({ type: "change.detected", monitor: { id: monitor.id, goal: monitor.goal }, ...view });
        else writeLine(`\n${formatEvent(view, monitor.goal)}\n`);
        const payload = toWebhookPayload(event, monitor);
        if (monitor.webhookUrl) {
          const local = backend.resolveMonitor(monitor.id);
          track(
            deliverWebhook(engine.httpClient, monitor.webhookUrl, local.webhookSecret, payload).then((result) => {
              if (!result.ok && !json) writeLine(paint("yellow", `! webhook delivery failed (${result.status ?? result.error ?? "no response"})`));
            }),
          );
        }
        if (options.exec) track(runExecHook(options.exec, payload));
      },
    },
  });

  const monitors = store.listMonitors().filter((monitor) => monitor.status === "active");
  if (!json) {
    const pages = new Set(monitors.map((monitor) => monitor.url)).size;
    const model = settings.llmEnabled
      ? `judge ${paint("cyan", settings.engine.llm.judgeModel)}`
      : paint("yellow", `keyword-only mode (${settings.llmDisabledReason})`);
    writeLine(`${paint("bold", "tripwire")}  watching ${monitors.length} monitor${monitors.length === 1 ? "" : "s"} on ${pages} page${pages === 1 ? "" : "s"} · ${model}`);
    writeLine(paint("dim", `${settings.dbPath} · Ctrl+C to stop\n`));
    if (monitors.length === 0) writeLine(paint("yellow", 'No active monitors. Add one with: tripwire add <url> --goal "what matters"'));
  }

  engine.start();

  await new Promise<void>((resolve) => {
    let stopping = false;
    const stop = async () => {
      if (stopping) return;
      stopping = true;
      if (!json) writeLine(paint("dim", "\nstopping…"));
      await engine.stop();
      await Promise.allSettled([...pending]);
      store.close();
      resolve();
    };
    process.once("SIGINT", () => void stop());
    process.once("SIGTERM", () => void stop());
  });
};
