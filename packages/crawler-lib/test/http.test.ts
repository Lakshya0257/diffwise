import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HostRateLimiter, HttpClient, PageFetcher, RobotsPolicy } from "../src";

let server: Server;
let base = "";

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === "/robots.txt") {
      res.end("User-agent: *\nDisallow: /private\n");
    } else if (req.url === "/redirect") {
      res.writeHead(302, { location: "/page" }).end();
    } else if (req.url === "/page") {
      if (req.headers["if-none-match"] === '"v1"') {
        res.writeHead(304).end();
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", etag: '"v1"' }).end("<p>hello</p>");
    } else if (req.url === "/big") {
      res.writeHead(200, { "content-type": "text/html" }).end("x".repeat(5000));
    } else if (req.url === "/pdf") {
      res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF");
    } else {
      res.writeHead(503).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const client = (allowPrivateNetworks: boolean) =>
  new HttpClient({ timeoutMs: 2000, maxBytes: 1000, userAgent: "TestBot", allowPrivateNetworks });

describe("HttpClient and PageFetcher", () => {
  it("refuses private addresses by default", async () => {
    await expect(client(false).getText(`${base}/page`)).rejects.toThrow(/non-public/);
  });

  it("follows redirects and supports conditional requests", async () => {
    const fetcher = new PageFetcher(client(true));
    const first = await fetcher.fetch(`${base}/redirect`);
    expect(first.kind).toBe("ok");
    if (first.kind !== "ok") return;
    expect(first.html).toBe("<p>hello</p>");
    expect(first.finalUrl).toBe(`${base}/page`);
    const second = await fetcher.fetch(`${base}/page`, { etag: first.etag, lastModified: null });
    expect(second.kind).toBe("not_modified");
  });

  it("caps response size and rejects non-html", async () => {
    const fetcher = new PageFetcher(client(true));
    await expect(fetcher.fetch(`${base}/big`)).rejects.toThrow(/exceeded/);
    await expect(fetcher.fetch(`${base}/pdf`)).rejects.toThrow(/content type/);
  });

  it("marks server errors as retryable", async () => {
    await expect(new PageFetcher(client(true)).fetch(`${base}/down`)).rejects.toMatchObject({ retryable: true, statusCode: 503 });
  });
});

describe("RobotsPolicy and HostRateLimiter", () => {
  it("honours disallow rules", async () => {
    const policy = new RobotsPolicy(client(true), { userAgent: "TestBot" });
    expect((await policy.check(`${base}/page`)).allowed).toBe(true);
    expect((await policy.check(`${base}/private/area`)).allowed).toBe(false);
  });

  it("spaces requests to the same host", async () => {
    const limiter = new HostRateLimiter(100);
    const started = Date.now();
    await Promise.all([limiter.acquire("a.com"), limiter.acquire("a.com"), limiter.acquire("a.com")]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(190);
  });
});
