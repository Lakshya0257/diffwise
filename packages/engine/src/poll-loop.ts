import { sleep } from "utils";
import type { EngineLogger } from "./types";

export interface PollLoopOptions<T> {
  name: string;
  concurrency: number;
  pollIntervalMs: number;
  claim: (limit: number) => Promise<T[]>;
  handle: (item: T) => Promise<void>;
  describe: (item: T) => Record<string, unknown>;
  logger: EngineLogger;
}

export class PollLoop<T> {
  private readonly controller = new AbortController();
  private readonly inflight = new Set<Promise<void>>();
  private loop: Promise<void> | null = null;

  constructor(private readonly options: PollLoopOptions<T>) {}

  start(): void {
    this.loop ??= this.run();
  }

  async stop(): Promise<void> {
    this.controller.abort();
    await this.loop;
    await Promise.allSettled([...this.inflight]);
  }

  private async run(): Promise<void> {
    const { signal } = this.controller;
    while (!signal.aborted) {
      const capacity = this.options.concurrency - this.inflight.size;
      if (capacity <= 0) {
        await Promise.race(this.inflight);
        continue;
      }
      let items: T[] = [];
      try {
        items = await this.options.claim(capacity);
      } catch (error) {
        this.options.logger.error({ err: error, loop: this.options.name }, "claim failed");
      }
      for (const item of items) this.track(item);
      if (items.length < capacity) await sleep(this.options.pollIntervalMs, signal);
    }
  }

  private track(item: T): void {
    const task = this.options
      .handle(item)
      .catch((error: unknown) =>
        this.options.logger.error({ err: error, loop: this.options.name, ...this.options.describe(item) }, "task failed"),
      )
      .finally(() => this.inflight.delete(task));
    this.inflight.add(task);
  }
}
