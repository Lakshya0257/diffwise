import { HttpClient } from "crawler-lib";
import { engineConfig } from "./index";

export const deliveryHttpClient = new HttpClient({
  timeoutMs: engineConfig.fetch.timeoutMs,
  maxBytes: 64 * 1024,
  userAgent: engineConfig.fetch.userAgent,
  allowPrivateNetworks: engineConfig.fetch.allowPrivateNetworks,
});
