import { spawn } from "node:child_process";
import type { WebhookPayload } from "@diffwise/types";
import type { HttpClient } from "crawler-lib";
import { signWebhook, sleep, WEBHOOK_SIGNATURE_HEADER } from "utils";

const RETRY_DELAYS_MS = [1000, 4000, 15_000];

export const deliverWebhook = async (
  client: HttpClient,
  url: string,
  secret: string,
  payload: WebhookPayload,
): Promise<{ ok: boolean; status: number | null; error?: string }> => {
  const body = JSON.stringify(payload);
  let lastStatus: number | null = null;
  let lastError: string | undefined;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const response = await client.postJson(
        url,
        body,
        {
          [WEBHOOK_SIGNATURE_HEADER]: signWebhook(secret, timestamp, body),
          "diffwise-event-id": payload.id,
          "diffwise-delivery-attempt": String(attempt + 1),
        },
        10_000,
      );
      lastStatus = response.status;
      if (response.status >= 200 && response.status < 300) return { ok: true, status: response.status };
      if (response.status === 410) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "delivery failed";
    }
    const delay = RETRY_DELAYS_MS[attempt];
    if (delay !== undefined) await sleep(delay);
  }
  return { ok: false, status: lastStatus, ...(lastError ? { error: lastError } : {}) };
};

export const runExecHook = (command: string, payload: WebhookPayload): Promise<number | null> =>
  new Promise((resolve) => {
    const child = spawn(command, {
      shell: true,
      stdio: ["pipe", "inherit", "inherit"],
      env: {
        ...process.env,
        DIFFWISE_EVENT_ID: payload.id,
        DIFFWISE_EVENT_URL: payload.url,
        DIFFWISE_EVENT_SUMMARY: payload.summary,
        DIFFWISE_EVENT_IMPORTANCE: payload.importance,
        DIFFWISE_MONITOR_ID: payload.monitor.id,
        DIFFWISE_MONITOR_GOAL: payload.monitor.goal,
      },
    });
    child.on("error", () => resolve(null));
    child.on("close", (code) => resolve(code));
    child.stdin.end(JSON.stringify(payload));
  });
