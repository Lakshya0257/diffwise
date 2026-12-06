import { hmacSha256Hex, safeEqualHex } from "../hash";

export const WEBHOOK_SIGNATURE_HEADER = "tripwire-signature";
const DEFAULT_TOLERANCE_SEC = 300;

export const signWebhook = (secret: string, timestampSec: number, body: string): string =>
  `t=${timestampSec},v1=${hmacSha256Hex(secret, `${timestampSec}.${body}`)}`;

export const verifyWebhookSignature = (
  secret: string,
  header: string,
  body: string,
  nowSec = Math.floor(Date.now() / 1000),
  toleranceSec = DEFAULT_TOLERANCE_SEC,
): boolean => {
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const [name, ...rest] = part.trim().split("=");
      return [name, rest.join("=")];
    }),
  );
  const timestamp = Number(parts.t);
  const signature = parts.v1;
  if (!Number.isFinite(timestamp) || !signature) return false;
  if (Math.abs(nowSec - timestamp) > toleranceSec) return false;
  return safeEqualHex(hmacSha256Hex(secret, `${timestamp}.${body}`), signature);
};
