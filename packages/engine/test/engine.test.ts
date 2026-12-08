import { heuristicGoalSpec } from "ai-caller";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createEngine, type Engine, type EventRecord, resolveEngineConfig } from "../src";
import { MemoryStore } from "./memory-store";

let server: Server;
let base = "";
let price = 49;
let hits = 0;

const silent = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };

const renderPage = (): string =>
  [
    "<html><body><h2>Pricing</h2><h3>Pro</h3>",
    `<div class="price">$${price}/mo</div>`,
    `<p class="stamp">rendered ${Date.now()} ${hits}</p>`,
    `<div class="team"><p>Photo ${Math.random()}</p></div>`,
    "</body></html>",
  ].join("");

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === "/robots.txt") {
      res.writeHead(404).end();
      return;
    }
    hits++;
    res.writeHead(200, { "content-type": "text/html" }).end(renderPage());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("engine pipeline", () => {
  const store = new MemoryStore();
  const delivered: EventRecord[] = [];
  let engine: Engine;

  beforeAll(() => {
    engine = createEngine({
      store,
      logger: silent,
      config: resolveEngineConfig({
        llm: { enabled: false },
        fetch: { allowPrivateNetworks: true, hostMinIntervalMs: 0, probeDelayMs: 50 },
        schedule: { minIntervalSec: 60, maxIntervalSec: 600 },
      }),
      hooks: { onEvent: (event) => void delivered.push(event) },
    });
  });

  afterAll(() => engine.stop());

  it("baselines, ignores learned noise and reports a real change once", async () => {
    const page = store.addPage(`${base}/pricing`);
    store.addMonitor(page.id, {
      id: "m1",
      goal: "pricing changes",
      goalSpec: heuristicGoalSpec("pricing changes"),
      goalHash: "g1",
      webhookUrl: null,
    });

    await engine.checkOnce(store.page(page.id));
    const baselined = store.page(page.id);
    expect(baselined.blocks?.length).toBeGreaterThan(0);
    expect(Object.keys(baselined.noise).sort()).toEqual(["body>div.team>p", "body>p.stamp"]);

    await engine.checkOnce(store.page(page.id));
    await engine.checkOnce(store.page(page.id));
    expect(store.events).toHaveLength(0);

    price = 39;
    await engine.checkOnce(store.page(page.id));
    await engine.flushStats();

    expect(store.events).toHaveLength(1);
    expect(store.events[0]?.changes.modified).toEqual([{ heading: "Pricing › Pro", before: "$49/mo", after: "$39/mo" }]);
    expect(store.events[0]?.stage).toBe("fallback");
    expect(delivered).toHaveLength(1);
    expect(store.stats.get("checks")).toBe(4);
    expect(store.stats.get("noise_only")).toBe(2);
    expect(store.stats.get("changed")).toBe(1);
    expect(store.stats.get("alerted_changes")).toBe(1);
    expect(store.page(page.id).observations).toHaveLength(3);
    expect(store.scoped.filter((entry) => entry.metric === "checks").every((entry) => entry.pageId === page.id && entry.monitorId === null)).toBe(true);
    expect(store.scoped.find((entry) => entry.metric === "alerts")).toMatchObject({ pageId: page.id, monitorId: "m1", value: 1 });
  });

  it("drops changes that do not match the goal", async () => {
    const page = store.addPage(`${base}/other`);
    store.addMonitor(page.id, {
      id: "m2",
      goal: "careers and hiring",
      goalSpec: heuristicGoalSpec("careers and hiring"),
      goalHash: "g2",
      webhookUrl: null,
    });
    await engine.checkOnce(store.page(page.id));
    const before = store.events.length;
    price = 29;
    await engine.checkOnce(store.page(page.id));
    expect(store.events.length).toBe(before);
  });

  it("backs off on fetch failures", async () => {
    const page = store.addPage("http://127.0.0.1:1/unreachable");
    await engine.checkOnce(store.page(page.id));
    const failed = store.page(page.id);
    expect(failed.consecutiveFailures).toBe(1);
    expect(failed.lastError).toBeTruthy();
    expect(failed.nextCheckAt?.getTime()).toBeGreaterThan(Date.now() + 60_000);
  });
});
