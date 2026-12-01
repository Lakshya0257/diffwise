import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sha256Hex = (input: string): string => createHash("sha256").update(input).digest("hex");

export const shortHash = (input: string): string => sha256Hex(input).slice(0, 16);

export const hmacSha256Hex = (secret: string, payload: string): string =>
  createHmac("sha256", secret).update(payload).digest("hex");

export const randomToken = (bytes: number): string => randomBytes(bytes).toString("base64url");

export const safeEqualHex = (a: string, b: string): boolean => {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
};
