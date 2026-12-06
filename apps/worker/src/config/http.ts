import { HttpClient, HostRateLimiter, PageFetcher, RobotsPolicy } from "crawler-lib";
import { workerConfig } from "./index";

export const httpClient = new HttpClient({
  timeoutMs: workerConfig.fetch.timeoutMs,
  maxBytes: workerConfig.fetch.maxBytes,
  userAgent: workerConfig.fetch.userAgent,
  allowPrivateNetworks: workerConfig.fetch.allowPrivateNetworks,
});

export const pageFetcher = new PageFetcher(httpClient);

export const robotsPolicy = new RobotsPolicy(httpClient, { userAgent: workerConfig.fetch.userAgent });

export const hostRateLimiter = new HostRateLimiter(workerConfig.fetch.hostMinIntervalMs);
