import "./silence-warnings";
import { parseArgs } from "node:util";
import { showEvents } from "./commands/events";
import { addMonitor, listMonitors, removeMonitor, setStatus, showStats } from "./commands/manage";
import { serveMcp } from "./commands/mcp";
import { runForeground } from "./commands/run";
import type { GlobalOptions } from "./config";
import { UserError } from "./local/backend";
import { paint } from "./output";
import { openRuntime } from "./runtime";

const VERSION = "0.1.0";

const HELP = `${paint("bold", "diffwise")} — watch web pages for changes that matter

${paint("bold", "Usage")}
  diffwise watch <url> --goal "<what matters>"   add a monitor and start watching
  diffwise add <url> --goal "<what matters>"     add a monitor
  diffwise run                                   watch every active monitor
  diffwise list                                  show monitors
  diffwise events [--follow]                     show detected changes
  diffwise pause <id> | resume <id> | remove <id>
  diffwise stats [--days 7]                      show the check funnel
  diffwise mcp                                   run as an MCP server for AI agents

${paint("bold", "Options")}
  --goal <text>        what kind of change should trigger an alert
  --webhook <url>      POST signed change events to this URL
  --every <duration>   check at least this often, e.g. 15m, 1h
  --exec <command>     run a shell command per change, event JSON on stdin
  --monitor <id>       filter events by monitor
  --json               machine-readable output, one JSON object per line
  --db <path>          database file (default ~/.diffwise/diffwise.db)
  --no-llm             keyword rules only, no model calls
  --allow-private      allow localhost and private network URLs
  --verbose            log engine warnings
  -h, --help           show help
  -v, --version        show version

${paint("bold", "Models")}
  Set QUBRID_API_KEY for DeepSeek on Qubrid, or point JUDGE_MODEL, ESCALATION_MODEL and
  GOAL_COMPILER_MODEL at any provider:model such as openai:gpt-4.1-mini or
  openai-compatible:llama3.1:8b with LLM_BASE_URL. Without a key diffwise runs on keyword rules.
`;

const parse = () =>
  parseArgs({
    allowPositionals: true,
    strict: true,
    options: {
      goal: { type: "string", short: "g" },
      webhook: { type: "string" },
      every: { type: "string" },
      exec: { type: "string" },
      monitor: { type: "string" },
      limit: { type: "string" },
      days: { type: "string" },
      follow: { type: "boolean", short: "f", default: false },
      json: { type: "boolean", default: false },
      db: { type: "string" },
      "no-llm": { type: "boolean", default: false },
      "allow-private": { type: "boolean", default: false },
      verbose: { type: "boolean", default: false },
      quiet: { type: "boolean", short: "q", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });

const requireArg = (value: string | undefined, message: string): string => {
  if (!value) throw new UserError(message);
  return value;
};

const main = async (): Promise<void> => {
  const { values, positionals } = parse();
  const [command, target] = positionals;
  if (values.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  if (values.help || !command || command === "help") {
    process.stdout.write(HELP);
    return;
  }

  const options: GlobalOptions = {
    db: values.db,
    noLlm: values["no-llm"],
    allowPrivate: values["allow-private"],
    verbose: values.verbose,
    json: values.json,
  };
  const runtime = openRuntime(options);

  switch (command) {
    case "watch":
      await addMonitor(runtime, {
        url: requireArg(target, "watch needs a URL"),
        goal: requireArg(values.goal, 'watch needs --goal "<what matters>"'),
        webhook: values.webhook,
        every: values.every,
      });
      if (!values.json) process.stdout.write("\n");
      await runForeground(runtime, { exec: values.exec, quiet: values.quiet });
      return;
    case "add":
      await addMonitor(runtime, {
        url: requireArg(target, "add needs a URL"),
        goal: requireArg(values.goal, 'add needs --goal "<what matters>"'),
        webhook: values.webhook,
        every: values.every,
      });
      break;
    case "run":
      await runForeground(runtime, { exec: values.exec, quiet: values.quiet });
      return;
    case "list":
    case "ls":
      await listMonitors(runtime);
      break;
    case "remove":
    case "rm":
      await removeMonitor(runtime, requireArg(target, "remove needs a monitor id"));
      break;
    case "pause":
      await setStatus(runtime, requireArg(target, "pause needs a monitor id"), "paused");
      break;
    case "resume":
      await setStatus(runtime, requireArg(target, "resume needs a monitor id"), "active");
      break;
    case "events":
      await showEvents(runtime, { monitor: values.monitor, limit: Number(values.limit ?? 20), follow: values.follow });
      return;
    case "stats":
      await showStats(runtime, Number(values.days ?? 7));
      break;
    case "mcp":
      await serveMcp(runtime, VERSION);
      return;
    default:
      throw new UserError(`Unknown command "${command}". Run diffwise --help.`);
  }
  runtime.store.close();
};

main().catch((error: unknown) => {
  const known = error instanceof UserError || (error as { code?: string }).code?.startsWith("ERR_PARSE_ARGS");
  process.stderr.write(`${paint("red", "error")} ${error instanceof Error ? error.message : String(error)}\n`);
  if (!known && error instanceof Error && error.stack) process.stderr.write(`${paint("dim", error.stack)}\n`);
  process.exit(1);
});
