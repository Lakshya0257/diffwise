# diffwise

Watch any web page for the changes you care about, described in plain language. Diffwise learns which parts of a page change on their own, filters every change against your goal, and only calls a language model when a change has a real chance of mattering.

No server, no database setup, no account. State lives in one SQLite file in `~/.diffwise`.

```bash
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

Requires Node 22.13 or newer.

## How it stays cheap

Every check runs through stages that each cost more than the last, and most checks stop early:

1. Conditional requests skip pages that did not change at all.
2. A noise model, learned by fetching each page twice on the first check, ignores timestamps, rotating banners and tokens.
3. A block-level diff isolates exactly what changed.
4. A keyword, pattern and section prefilter compiled from your goal drops unrelated changes.
5. A verdict cache reuses earlier judgements.
6. A fast model judges what is left, and a stronger model is used only when the fast one is unsure.

The schedule adapts per page: pages that rarely change are visited rarely.

## Commands

| Command | What it does |
| --- | --- |
| `diffwise watch <url> --goal "…"` | add a monitor and start watching in the foreground |
| `diffwise add <url> --goal "…"` | add a monitor without starting |
| `diffwise run` | watch every active monitor |
| `diffwise list` | list monitors |
| `diffwise events [--follow]` | show detected changes |
| `diffwise pause \| resume \| remove <id>` | manage a monitor by id or id prefix |
| `diffwise stats [--days 7]` | print the check funnel |
| `diffwise mcp` | run as an MCP server for AI agents |

Options: `--webhook <url>` posts signed events, `--exec "<command>"` runs a command per change with the event JSON on stdin, `--every 15m` sets the slowest check interval, `--json` prints one JSON object per line, `--no-llm` uses keyword rules only, `--db <path>` picks the database file.

## Models

Diffwise works without any model key, using keyword rules. For model judgements, set one provider key:

```bash
export QUBRID_API_KEY=...
```

The defaults are DeepSeek V4 Flash as the judge and DeepSeek V4 Pro for escalations and goal compilation, served by Qubrid. Any provider works by setting `JUDGE_MODEL`, `ESCALATION_MODEL` and `GOAL_COMPILER_MODEL` to `provider:model`:

| Provider | Example | Key |
| --- | --- | --- |
| `deepseek-ai` | `deepseek-ai:DeepSeek-V4-Flash` | `QUBRID_API_KEY` |
| `openai` | `openai:gpt-4.1-mini` | `OPENAI_API_KEY` |
| `anthropic` | `anthropic:claude-haiku-5-5` | `ANTHROPIC_API_KEY` |
| `gemini` | `gemini:gemini-2.5-flash` | `GOOGLE_GENERATIVE_AI_API_KEY` |
| `openai-compatible` | `openai-compatible:llama3.1:8b` | `LLM_BASE_URL` (Ollama, vLLM, LM Studio) |

Keys can also live in `~/.diffwise/.env`.

## Use it from an AI agent

```json
{
  "mcpServers": {
    "diffwise": {
      "command": "npx",
      "args": ["-y", "diffwise", "mcp"],
      "env": { "QUBRID_API_KEY": "…" }
    }
  }
}
```

Tools: `create_monitor`, `list_monitors`, `get_monitor_events`, `poll_events`, `set_monitor_status`, `delete_monitor`, `get_funnel_stats`. Checks run in the background while the client keeps the server open.

## Webhooks

Deliveries carry `diffwise-signature: t=<unix>,v1=<hex>`, where `v1` is `HMAC-SHA256(secret, "<t>.<body>")` with the secret printed when the monitor is created.

## Safety

Diffwise refuses private, loopback and link-local addresses, including after redirects, honours `robots.txt` and `Crawl-delay`, spaces requests to each host, caps response size, and treats page text as untrusted data in every model prompt.

## Self-hosting for teams

The full stack, with a REST API, PostgreSQL workers that scale horizontally, durable webhook delivery and a dashboard, lives in the same repository: https://github.com/Lakshya0257/diffwise

## License

MIT
