import { describe, expect, it } from "vitest";
import { signWebhook, verifyWebhookSignature } from "../src/webhook";

describe("webhook signatures", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ id: "evt_1" });

  it("verifies its own signatures", () => {
    const now = 1_765_000_000;
    expect(verifyWebhookSignature(secret, signWebhook(secret, now, body), body, now)).toBe(true);
  });

  it("rejects tampering, wrong secrets and stale timestamps", () => {
    const now = 1_765_000_000;
    const header = signWebhook(secret, now, body);
    expect(verifyWebhookSignature(secret, header, `${body} `, now)).toBe(false);
    expect(verifyWebhookSignature("other", header, body, now)).toBe(false);
    expect(verifyWebhookSignature(secret, header, body, now + 3600)).toBe(false);
    expect(verifyWebhookSignature(secret, "garbage", body, now)).toBe(false);
  });
});
