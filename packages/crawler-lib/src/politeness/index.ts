import { sleep } from "utils";

export class HostRateLimiter {
  private readonly nextSlot = new Map<string, number>();

  constructor(
    private readonly minIntervalMs: number,
    private readonly maxTrackedHosts = 50_000,
  ) {}

  async acquire(host: string, crawlDelayMs = 0, signal?: AbortSignal): Promise<void> {
    const now = Date.now();
    const spacing = Math.max(this.minIntervalMs, crawlDelayMs);
    const slot = Math.max(now, this.nextSlot.get(host) ?? 0);
    this.nextSlot.set(host, slot + spacing);
    this.prune(now);
    await sleep(slot - now, signal);
  }

  private prune(now: number): void {
    if (this.nextSlot.size <= this.maxTrackedHosts) return;
    for (const [host, slot] of this.nextSlot) {
      if (slot < now) this.nextSlot.delete(host);
    }
  }
}
