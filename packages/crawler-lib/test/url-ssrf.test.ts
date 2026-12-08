import { describe, expect, it } from "vitest";
import { assertIpLiteralAllowed, assertPublicHost, isPublicAddress, normalizeUrl } from "../src";

describe("normalizeUrl", () => {
  it("lowercases host, drops fragments and tracking params, sorts query", () => {
    expect(normalizeUrl("https://Example.COM./pricing?b=2&utm_source=x&a=1#plans").toString()).toBe(
      "https://example.com/pricing?a=1&b=2",
    );
  });

  it("rejects unsupported protocols and credentials", () => {
    expect(() => normalizeUrl("ftp://example.com")).toThrow();
    expect(() => normalizeUrl("https://user:pass@example.com")).toThrow();
    expect(() => normalizeUrl("not a url")).toThrow();
  });
});

describe("ssrf guard", () => {
  it("classifies addresses", () => {
    expect(isPublicAddress("93.184.216.34")).toBe(true);
    for (const address of ["127.0.0.1", "10.0.0.1", "192.168.1.1", "169.254.169.254", "::1", "fc00::1", "::ffff:127.0.0.1", "0.0.0.0"]) {
      expect(isPublicAddress(address)).toBe(false);
    }
  });

  it("blocks private ip literals unless allowed", async () => {
    expect(() => assertIpLiteralAllowed("169.254.169.254", false)).toThrow();
    await expect(assertPublicHost("127.0.0.1", false)).rejects.toThrow();
    await expect(assertPublicHost("[::1]", false)).rejects.toThrow();
  });
});

describe("private network mode", () => {
  it("still blocks link-local metadata and unspecified addresses", async () => {
    expect(() => assertIpLiteralAllowed("169.254.169.254", true)).toThrow();
    expect(() => assertIpLiteralAllowed("0.0.0.0", true)).toThrow();
    expect(() => assertIpLiteralAllowed("127.0.0.1", true)).not.toThrow();
    await expect(assertPublicHost("10.1.2.3", true)).resolves.toBeUndefined();
  });
});
