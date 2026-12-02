import { FetchError } from "utils";
import { HttpClient } from "./index";

export interface ConditionalHeaders {
  etag: string | null;
  lastModified: string | null;
}

export type PageFetchResult =
  | { kind: "not_modified" }
  | { kind: "ok"; html: string; etag: string | null; lastModified: string | null; finalUrl: string };

const ACCEPTED_TYPES = /(text\/html|application\/xhtml\+xml|text\/plain)/i;

export class PageFetcher {
  constructor(private readonly client: HttpClient) {}

  async fetch(url: string, conditional: ConditionalHeaders = { etag: null, lastModified: null }): Promise<PageFetchResult> {
    const headers: Record<string, string> = {};
    if (conditional.etag) headers["if-none-match"] = conditional.etag;
    if (conditional.lastModified) headers["if-modified-since"] = conditional.lastModified;
    const response = await this.client.getText(url, headers);
    if (response.status === 304) return { kind: "not_modified" };
    if (response.status >= 400) {
      throw new FetchError(`HTTP ${response.status}`, HttpClient.isRetryableStatus(response.status), response.status);
    }
    const contentType = response.headers["content-type"];
    if (contentType && !ACCEPTED_TYPES.test(contentType)) {
      throw new FetchError(`Unsupported content type ${contentType}`, false, response.status);
    }
    return {
      kind: "ok",
      html: response.body,
      etag: response.headers.etag ?? null,
      lastModified: response.headers["last-modified"] ?? null,
      finalUrl: response.finalUrl,
    };
  }
}
