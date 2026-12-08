import { describe, expect, it } from "vitest";
import { appendObservation, estimateChangeRate, failureBackoffSec, MAX_OBSERVATIONS, nextIntervalSec } from "../src";

const HOUR = 3600;

describe("estimateChangeRate", () => {
  it("recovers the rate of a page that changes about every six hours", () => {
    const observations = Array.from({ length: 64 }, (_, i) => ({ intervalSec: HOUR, changed: i % 6 === 0 }));
    const meanHoursBetweenChanges = 1 / (estimateChangeRate(observations) * HOUR);
    expect(meanHoursBetweenChanges).toBeGreaterThan(4);
    expect(meanHoursBetweenChanges).toBeLessThan(8);
  });

  it("lets short-interval data dominate the prior", () => {
    const observations = Array.from({ length: 60 }, (_, i) => ({ intervalSec: 5, changed: i % 10 === 0 }));
    const meanSecondsBetweenChanges = 1 / estimateChangeRate(observations);
    expect(meanSecondsBetweenChanges).toBeGreaterThan(25);
    expect(meanSecondsBetweenChanges).toBeLessThan(90);
  });

  it("falls back to the daily prior with no observations", () => {
    const rate = estimateChangeRate([]);
    expect(1 / (rate * 86_400)).toBeCloseTo(1 / Math.log(2), 1);
  });

  it("checks static pages less often than busy ones", () => {
    const bounds = { minSec: 300, maxSec: 86_400 };
    const busy = estimateChangeRate(Array.from({ length: 30 }, () => ({ intervalSec: HOUR, changed: true })));
    const quiet = estimateChangeRate(Array.from({ length: 30 }, () => ({ intervalSec: HOUR, changed: false })));
    expect(nextIntervalSec(busy, 0.3, bounds)).toBeLessThan(nextIntervalSec(quiet, 0.3, bounds));
    expect(nextIntervalSec(quiet, 0.3, bounds)).toBeLessThanOrEqual(bounds.maxSec);
  });
});

describe("scheduling helpers", () => {
  it("backs off exponentially within bounds", () => {
    const bounds = { minSec: 300, maxSec: 86_400 };
    expect(failureBackoffSec(1, bounds)).toBe(600);
    expect(failureBackoffSec(30, bounds)).toBe(86_400);
  });

  it("keeps a bounded observation window", () => {
    let list = [] as ReturnType<typeof appendObservation>;
    for (let i = 0; i < 100; i++) list = appendObservation(list, { intervalSec: 60, changed: false });
    expect(list).toHaveLength(MAX_OBSERVATIONS);
  });
});
