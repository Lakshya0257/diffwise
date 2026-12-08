import { pino, type Logger } from "pino";

export type { Logger };

export const createLogger = (name: string, level = process.env.LOG_LEVEL ?? "info"): Logger =>
  pino({
    name,
    level,
    base: { service: name },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: ["req.headers.authorization", 'req.headers["x-api-key"]', "*.webhookSecret", "*.apiKey"],
      remove: true,
    },
  });

export const logger = createLogger(process.env.SERVICE_NAME ?? "diffwise");
