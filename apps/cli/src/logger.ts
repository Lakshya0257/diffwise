import type { EngineLogger } from "engine";
import { paint } from "./output";

const describe = (payload: object): string => {
  const fields = Object.entries(payload)
    .filter(([key]) => key !== "err")
    .map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`);
  const error = (payload as { err?: unknown }).err;
  if (error) fields.push(`error=${error instanceof Error ? error.message : String(error)}`);
  return fields.join(" ");
};

export const createCliLogger = (verbose: boolean): EngineLogger => {
  const write = (label: string, message: string, payload: object) => {
    process.stderr.write(`${label} ${message} ${paint("dim", describe(payload))}\n`);
  };
  return {
    debug: (payload, message) => {
      if (verbose) write(paint("dim", "debug"), message, payload);
    },
    info: (payload, message) => {
      if (verbose) write(paint("cyan", "info "), message, payload);
    },
    warn: (payload, message) => {
      if (verbose) write(paint("yellow", "warn "), message, payload);
    },
    error: (payload, message) => write(paint("red", "error"), message, payload),
  };
};

export const silentLogger: EngineLogger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
