import { heuristicGoalSpec } from "ai-caller";
import { describe, expect, it } from "vitest";
import { parseDuration } from "../src/runtime";
import { SqliteStore } from "../src/store/sqlite.store";

const newMonitor = (store: SqliteStore, url: string, goal: string, maxIntervalSec: number | null = null) =>
  store.createMonitor({
    url,
    host: new URL(url).host,
    goal,
    goalSpec: heuristicGoalSpec(goal),
    goalHash: goal,
    webhookUrl: null,
    webhookSecret: "whsec_test",
    maxIntervalSec,
  });

describe("SqliteStore", () => {
  it("shares one page between monitors and tracks the tightest interval", async () => {
    const store = new SqliteStore(":memory:");
    const first = newMonitor(store, "https://example.com/pricing", "pricing changes", 3600);
    const second = newMonitor(store, "https://example.com/pricing", "new plans", 600);
    expect(first.pageId).toBe(second.pageId);
    const [page] = await store.claimDuePages(10, 60);
    expect(page?.maxIntervalSec).toBe(600);
    expect(await store.activeMonitorsForPage(first.pageId)).toHaveLength(2);
    store.close();
  });

  it("leases claimed pages and releases them on update", async () => {
    const store = new SqliteStore(":memory:");
    const monitor = newMonitor(store, "https://example.com/a", "anything relevant");
    expect(await store.claimDuePages(10, 60)).toHaveLength(1);
    expect(await store.claimDuePages(10, 60)).toHaveLength(0);
    await store.updatePage(monitor.pageId, { nextCheckAt: new Date(Date.now() - 1000), observations: [{ intervalSec: 60, changed: true }] });
    const [page] = await store.claimDuePages(10, 60);
    expect(page?.observations).toEqual([{ intervalSec: 60, changed: true }]);
    store.close();
  });

  it("stops scheduling pages whose monitors are paused or removed", async () => {
    const store = new SqliteStore(":memory:");
    const monitor = newMonitor(store, "https://example.com/b", "pricing changes");
    store.setMonitorStatus(monitor.id, "paused");
    expect(await store.claimDuePages(10, 60)).toHaveLength(0);
    store.setMonitorStatus(monitor.id, "active");
    expect(await store.claimDuePages(10, 60)).toHaveLength(1);
    store.setMonitorStatus(monitor.id, "deleted");
    expect(store.getMonitor(monitor.id)).toBeNull();
    expect(store.listMonitors()).toHaveLength(0);
    store.close();
  });

  it("orders events by sequence for cursor polling", async () => {
    const store = new SqliteStore(":memory:");
    const monitor = newMonitor(store, "https://example.com/c", "pricing changes");
    const record = (summary: string) =>
      store.recordEvent({
        monitor,
        page: { id: monitor.pageId, url: monitor.url },
        summary,
        importance: "high",
        confidence: 0.9,
        stage: "judge",
        changes: { added: [], removed: [], modified: [] },
      });
    await record("one");
    await record("two");
    const all = store.listEventsAfter(0, 10);
    expect(all.map((event) => event.summary)).toEqual(["one", "two"]);
    expect(store.listEventsAfter(all[0]?.seq ?? 0, 10).map((event) => event.summary)).toEqual(["two"]);
    expect(store.listEventsBefore(Number.MAX_SAFE_INTEGER, 1, monitor.id).map((event) => event.summary)).toEqual(["two"]);
    store.close();
  });

  it("accumulates funnel stats and caches verdicts", async () => {
    const store = new SqliteStore(":memory:");
    const scope = { pageId: "p1", monitorId: null };
    await store.incrementStats([{ metric: "checks", value: 3, ...scope }, { metric: "changed", value: 1, ...scope }]);
    await store.incrementStats([{ metric: "checks", value: 2, ...scope }]);
    const day = new Date().toISOString().slice(0, 10);
    expect(store.statRows(day).sort((a, b) => a.metric.localeCompare(b.metric))).toEqual([
      { day, metric: "changed", total: 1 },
      { day, metric: "checks", total: 5 },
    ]);
    await store.putVerdict("k", { relevant: true, confidence: 1, importance: "high", summary: "s" });
    expect((await store.getVerdict("k"))?.summary).toBe("s");
    store.close();
  });
});

describe("parseDuration", () => {
  it("reads common units", () => {
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("15m")).toBe(900);
    expect(parseDuration("2h")).toBe(7200);
    expect(parseDuration("1d")).toBe(86_400);
    expect(parseDuration(undefined)).toBeUndefined();
    expect(() => parseDuration("soon")).toThrow();
  });
});
