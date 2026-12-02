import { Agent, request, type Dispatcher } from "undici";
import { BlockedDestinationError, FetchError } from "utils";
import { assertIpLiteralAllowed, createGuardedLookup } from "../ssrf";

export interface HttpClientOptions {
  timeoutMs: number;
  maxBytes: number;
  userAgent: string;
  allowPrivateNetworks: boolean;
  maxRedirects?: number;
}

export interface HttpTextResponse {
  status: number;
  finalUrl: string;
  headers: Record<string, string>;
  body: string;
}

export interface HttpPostResponse {
  status: number;
  body: string;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

const flattenHeaders = (headers: Dispatcher.ResponseData["headers"]): Record<string, string> => {
  const flat: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    flat[name.toLowerCase()] = Array.isArray(value) ? value.join(", ") : value;
  }
  return flat;
};

const charsetOf = (contentType: string | undefined): string => {
  const match = contentType?.match(/charset=["']?([\w-]+)/i);
  return match?.[1]?.toLowerCase() ?? "utf-8";
};

const decode = (buffer: Buffer, charset: string): string => {
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
};

export class HttpClient {
  private readonly agent: Agent;
  private readonly maxRedirects: number;

  constructor(private readonly options: HttpClientOptions) {
    this.maxRedirects = options.maxRedirects ?? 5;
    this.agent = new Agent({
      connect: { lookup: createGuardedLookup(options.allowPrivateNetworks), timeout: options.timeoutMs },
      headersTimeout: options.timeoutMs,
      bodyTimeout: options.timeoutMs,
      keepAliveTimeout: 10_000,
      connections: 16,
    });
  }

  async getText(url: string, headers: Record<string, string> = {}, maxBytes = this.options.maxBytes): Promise<HttpTextResponse> {
    let current = new URL(url);
    for (let hop = 0; hop <= this.maxRedirects; hop++) {
      assertIpLiteralAllowed(current.hostname, this.options.allowPrivateNetworks);
      const response = await this.send(current, {
        method: "GET",
        headers: { "user-agent": this.options.userAgent, accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5", ...headers },
      });
      const responseHeaders = flattenHeaders(response.headers);
      if (REDIRECT_STATUSES.has(response.statusCode) && responseHeaders.location) {
        await response.body.dump();
        current = new URL(responseHeaders.location, current);
        if (current.protocol !== "http:" && current.protocol !== "https:") {
          throw new FetchError(`Redirect to unsupported protocol ${current.protocol}`, false);
        }
        continue;
      }
      const buffer = await this.readCapped(response.body, maxBytes);
      return {
        status: response.statusCode,
        finalUrl: current.toString(),
        headers: responseHeaders,
        body: decode(buffer, charsetOf(responseHeaders["content-type"])),
      };
    }
    throw new FetchError(`Too many redirects for ${url}`, false);
  }

  async postJson(url: string, body: string, headers: Record<string, string>, timeoutMs: number): Promise<HttpPostResponse> {
    const target = new URL(url);
    assertIpLiteralAllowed(target.hostname, this.options.allowPrivateNetworks);
    const response = await this.send(
      target,
      {
        method: "POST",
        headers: { "user-agent": this.options.userAgent, "content-type": "application/json", ...headers },
        body,
      },
      timeoutMs,
    );
    const buffer = await this.readCapped(response.body, 64 * 1024).catch(() => Buffer.alloc(0));
    return { status: response.statusCode, body: buffer.toString("utf8") };
  }

  static isRetryableStatus(status: number): boolean {
    return RETRYABLE_STATUSES.has(status);
  }

  async close(): Promise<void> {
    await this.agent.close();
  }

  private async send(
    url: URL,
    init: { method: "GET" | "POST"; headers: Record<string, string>; body?: string },
    timeoutMs = this.options.timeoutMs,
  ): Promise<Dispatcher.ResponseData> {
    try {
      return await request(url, {
        ...init,
        dispatcher: this.agent,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (error instanceof BlockedDestinationError) throw new FetchError(error.message, false);
      const cause = (error as { cause?: unknown }).cause;
      if (cause instanceof BlockedDestinationError) throw new FetchError(cause.message, false);
      throw new FetchError(error instanceof Error ? error.message : "Network error", true);
    }
  }

  private async readCapped(body: Dispatcher.ResponseData["body"], maxBytes: number): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of body) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      total += buffer.length;
      if (total > maxBytes) {
        body.destroy();
        throw new FetchError(`Response exceeded ${maxBytes} bytes`, false);
      }
      chunks.push(buffer);
    }
    return Buffer.concat(chunks);
  }
}
