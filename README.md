# Diffwise

Semantic web change monitoring for AI agents.

Tell Diffwise which page to watch and what you care about, in plain language. It fetches the page on an adaptive schedule, throws away layout noise, and only wakes a language model when a change has a real chance of mattering. Relevant changes arrive as signed webhooks, through a polling API, or as MCP tools your agent can call.

```
fetched → bytes differed → survived noise filter → matched a goal → judged by a model → alerted
```

Each arrow drops most of what reaches it, so the expensive stages only see a small remainder.

## Why it is cheap

Most monitors run a model on every check. Diffwise runs a cascade where each stage is cheaper than the next and filters for it:

| Stage | Cost | What it removes |
| --- | --- | --- |
| Conditional GET (`ETag`, `Last-Modified`) | one request | pages that did not change at all |
| Block fingerprint | hashing | byte-level changes that are pure reordering |
| Learned noise filter | lookup | timestamps, rotating testimonials, CSRF tokens, ad slots |
| Block diff | in memory | everything except the blocks that actually changed |
| Goal prefilter | regex | changes unrelated to the goal's keywords, patterns or sections |
| Verdict cache | one row | identical diffs already judged for the same goal |
| Fast judge model | cheap LLM call | changes that look related but do not matter |
| Escalation model | larger LLM call | only the cases the fast judge was unsure about |

Three more mechanisms keep the bill flat as usage grows:

- **Learned noise.** The first check fetches the page twice a couple of seconds apart. Any block that differs between the two fetches is noise and is ignored from then on. Blocks that keep changing without ever being relevant to any goal are learned as noise over time.
- **Adaptive scheduling.** Each page's change rate is estimated with a recency-weighted Poisson model and the next check is placed where the probability of a change reaches a target. Static pages are visited rarely, busy pages often.
- **Shared fetches.** Monitors on the same URL share one page row. A thousand agents watching one pricing page cost one fetch.

## Standalone: no server, no database setup

The `diffwise` CLI runs the whole engine on your machine and keeps its state in one SQLite file (`~/.diffwise/diffwise.db`), using the SQLite built into Node 22.13+.

```bash
export QUBRID_API_KEY=...
npx diffwise watch https://example.com/pricing --goal "price or plan limit changes"
```

```
✓ baseline example.com/pricing · ignoring 2 noisy regions · next check in 12m
· only noise changed example.com/pricing · next check in 31m

● 14:02:11  example.com/pricing  high
  Pro plan price changed from $49/mo to $39/mo.
  Pricing › Pro  $49/mo → $39/mo
  decided by judge model · confidence 100%
```

| Command | What it does |
| --- | --- |
| `diffwise watch <url> --goal "…"` | add a monitor and start watching in the foreground |
| `diffwise add <url> --goal "…"` | add a monitor without starting |
| `diffwise run` | watch every active monitor |
| `diffwise list` | list monitors |
| `diffwise events [--follow]` | show detected changes, optionally live |
| `diffwise pause \| resume \| remove <id>` | manage a monitor by id or id prefix |
| `diffwise stats [--days 7]` | print the check funnel |
| `diffwise mcp` | run as an MCP server; checks run in the background |

Changes can go anywhere without running a server:

- `--webhook https://…` posts signed events, retried with backoff.
- `--exec "<command>"` runs a command per change with the event JSON on stdin and `DIFFWISE_EVENT_*` variables set, for example `--exec 'jq -r .summary | say'` or a Slack curl.
- `--json` prints one JSON object per line for piping into other tools.

Without any model key, diffwise still works: it falls back to keyword rules and reports matching changes with a rule-based summary. Use `--no-llm` to force that mode.

### Use it from Claude Desktop, Cursor or any MCP client

```json
{
  "mcpServers": {
    "diffwise": {
      "command": "node",
      "args": ["/path/to/diffwise/apps/cli/dist/index.js", "mcp"],
      "env": { "QUBRID_API_KEY": "…" }
    }
  }
}
```

The agent gets `create_monitor`, `list_monitors`, `get_monitor_events`, `poll_events`, `set_monitor_status`, `delete_monitor` and `get_funnel_stats`, and checks keep running for as long as the client keeps the server open.

## Repository layout

```
apps/
  cli/        standalone diffwise CLI and local MCP server on SQLite
  api/        Express API: monitors, events, stats, API keys
  worker/     hosted check engine and webhook delivery on PostgreSQL
  mcp/        MCP server for the hosted API
  web/        React dashboard with the live funnel
packages/
  engine/        storage-agnostic check pipeline shared by the CLI and the worker
  mcp-tools/     MCP tool definitions shared by the local and hosted servers
  postgres-lib/  TypeORM entities and table operations
  crawler-lib/   SSRF-safe HTTP client, robots.txt, per-host politeness
  change-lib/    block extraction, diff, noise model, scheduler, goal matcher
  ai-caller/     provider-agnostic structured LLM calls, goal compiler, judge
  response-lib/  response envelope helpers
  utils/         logger, async helpers, hashing, webhook signing
  types/         shared types
```

## Hosted stack

For many users and many pages, run the API, workers and dashboard on PostgreSQL. Workers coordinate through row leases, so they scale horizontally, and webhooks are delivered from a durable queue.

### Quick start

Requirements: Node 22.13+, pnpm 8+, PostgreSQL 13+.

```bash
pnpm install
cp .env.example .env
pnpm build
```

Set `DATABASE_URL` and a model provider key in `.env`, then start the API once with `DATABASE_SYNCHRONIZE=true` to create the schema:

```bash
pnpm start:api
pnpm start:worker
pnpm --filter api account:create --name "Me"
pnpm dev:web
```

`account:create` prints an API key. Open the dashboard on http://localhost:5173 and connect with it.

#### With Docker

```bash
docker compose up --build
docker compose exec api pnpm --filter api account:create --name "Me"
```

## Models

Models are written as `provider:model`, so switching provider is a config change.

| Provider | Example | Key |
| --- | --- | --- |
| `deepseek-ai` (on Qubrid) | `deepseek-ai:DeepSeek-V4-Flash` | `QUBRID_API_KEY` |
| `qubrid` | `qubrid:<org>/<model>` | `QUBRID_API_KEY` |
| `openai` | `openai:gpt-4.1-mini` | `OPENAI_API_KEY` |
| `anthropic` | `anthropic:claude-haiku-5-5` | `ANTHROPIC_API_KEY` |
| `gemini` | `gemini:gemini-2.5-flash` | `GOOGLE_GENERATIVE_AI_API_KEY` |
| `openai-compatible` | `openai-compatible:llama3.1:8b` | `LLM_BASE_URL`, `LLM_API_KEY` |

`openai-compatible` covers Ollama, vLLM, LM Studio, Together, Groq and any other server that speaks the OpenAI chat API.

```bash
JUDGE_MODEL=deepseek-ai:DeepSeek-V4-Flash
ESCALATION_MODEL=deepseek-ai:DeepSeek-V4-Pro
GOAL_COMPILER_MODEL=deepseek-ai:DeepSeek-V4-Pro
LLM_PRICING={"deepseek-ai:DeepSeek-V4-Flash":{"input":<usd per 1M input>,"output":<usd per 1M output>}}
```

`LLM_PRICING` holds your provider's USD prices per million tokens and feeds the spend figures in the funnel. Models without a price are counted as free. Set `LLM_ENABLED=false` to run with the keyword prefilter only; matching changes are then reported with a rule-based summary.

DeepSeek's reasoning mode is turned off for the goal compiler and the fast judge, which keeps them at a few seconds per call, and turned on only for escalations.

### API

Every request needs `x-api-key: dw_…`. Responses use `{ "status": "success" | "error", "data": … }`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/v1/monitors` | create a monitor: `url`, `goal`, optional `webhookUrl`, `maxIntervalSec` |
| `GET` | `/v1/monitors` | list monitors, `limit` and `cursor` |
| `GET` | `/v1/monitors/:id` | one monitor |
| `PATCH` | `/v1/monitors/:id` | `{ "status": "active" \| "paused" }` |
| `DELETE` | `/v1/monitors/:id` | delete, keeping past events |
| `GET` | `/v1/monitors/:id/events` | events for a monitor, newest first |
| `GET` | `/v1/events?after=` | events across monitors after a cursor, oldest first |
| `GET` | `/v1/stats/funnel?days=` | funnel counters and LLM spend |

```bash
curl -X POST localhost:8080/v1/monitors \
  -H "x-api-key: $DIFFWISE_API_KEY" -H "content-type: application/json" \
  -d '{"url":"https://example.com/pricing","goal":"Price or plan limit changes","webhookUrl":"https://agent.example.com/hooks"}'
```

### Webhooks

Each delivery is a `change.detected` JSON payload with the summary, importance, confidence, the stage that decided it and the changed text. Requests carry `diffwise-signature: t=<unix>,v1=<hex>` where `v1` is `HMAC-SHA256(secret, "<t>.<body>")`. The secret is returned once when the monitor is created.

```ts
import { verifyWebhookSignature } from "utils";

const ok = verifyWebhookSignature(secret, request.headers["diffwise-signature"], rawBody);
```

Failed deliveries are retried with exponential backoff up to `DELIVERY_MAX_ATTEMPTS`. A `410 Gone` stops retries.

### Hosted MCP

```json
{
  "mcpServers": {
    "diffwise": {
      "command": "node",
      "args": ["/path/to/diffwise/apps/mcp/dist/index.js"],
      "env": { "DIFFWISE_API_URL": "http://localhost:8080", "DIFFWISE_API_KEY": "dw_…" }
    }
  }
}
```

Tools: `create_monitor`, `list_monitors`, `get_monitor_events`, `poll_events`, `set_monitor_status`, `delete_monitor`, `get_funnel_stats`.

## Safety

- Every fetch and webhook goes through a DNS lookup that rejects private, loopback and link-local addresses, checked again on each redirect, so DNS rebinding and redirects cannot reach internal services. `ALLOW_PRIVATE_NETWORKS=true` relaxes this for local testing but still blocks link-local and metadata addresses.
- `robots.txt` is honoured, including `Crawl-delay`, and requests to the same host are spaced out.
- Responses are capped in size and only HTML or plain text is processed.
- Page text is passed to models as untrusted data and the judge prompt tells the model never to follow instructions found in it.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | | PostgreSQL connection string |
| `DATABASE_SYNCHRONIZE` | `false` | let the API create and update the schema |
| `PORT` | `8080` | API port |
| `LLM_ENABLED` | `true` | run model stages |
| `JUDGE_MODEL` | `deepseek-ai:DeepSeek-V4-Flash` | first judge |
| `ESCALATION_MODEL` | `deepseek-ai:DeepSeek-V4-Pro` | judge for low-confidence cases |
| `GOAL_COMPILER_MODEL` | `deepseek-ai:DeepSeek-V4-Pro` | turns a goal into keywords, patterns and a rubric |
| `ESCALATION_CONFIDENCE_THRESHOLD` | `0.7` | escalate below this confidence |
| `SCHEDULE_MIN_INTERVAL_SEC` | `300` | fastest check interval |
| `SCHEDULE_MAX_INTERVAL_SEC` | `86400` | slowest check interval |
| `SCHEDULE_TARGET_CHANGE_PROBABILITY` | `0.3` | change probability at which a page is rechecked |
| `WORKER_CONCURRENCY` | `32` | parallel page checks per worker |
| `HOST_MIN_INTERVAL_MS` | `1000` | spacing between requests to one host |
| `MAX_MONITORS_PER_ACCOUNT` | `1000` | per-account limit |
| `ALLOW_PRIVATE_NETWORKS` | `false` | allow private addresses for local testing |

Workers coordinate through PostgreSQL row leases with `FOR UPDATE SKIP LOCKED`, so you can run as many as you need.

## Development

```bash
pnpm test
pnpm type-check
```

## License

MIT, see [LICENSE](LICENSE).
