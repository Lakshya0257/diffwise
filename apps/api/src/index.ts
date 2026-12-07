import "reflect-metadata";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { config } from "postgres-lib";
import { logger } from "utils";
import { apiConfig } from "./config";
import { configureDatabase } from "./config/database";
import { apiKeyAuthMiddleware } from "./middleware/api-key-auth.middleware";
import { requestLoggerMiddleware } from "./middleware/request-logger.middleware";
import { eventRoutes } from "./routes/event.routes";
import { monitorRoutes } from "./routes/monitor.routes";
import { statsRoutes } from "./routes/stats.routes";

const app = express();

app.set("trust proxy", apiConfig.trustProxy);
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: true }));
app.use(express.json({ limit: "64kb" }));
app.use(requestLoggerMiddleware);

app.get("/health", (_req, res) => {
  const healthy = config.isDatabaseConnected();
  res.status(healthy ? 200 : 503).json({ status: healthy ? "OK" : "DEGRADED", timestamp: new Date().toISOString() });
});

const v1 = express.Router();
v1.use(apiKeyAuthMiddleware);
v1.use("/monitors", monitorRoutes());
v1.use("/events", eventRoutes());
v1.use("/stats", statsRoutes());
app.use("/v1", v1);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ status: "error", data: { message: "Route not found" } });
});

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const parseFailure = (err as { type?: string })?.type === "entity.parse.failed";
  if (parseFailure) {
    res.status(400).json({ status: "error", data: { message: "Request body is not valid JSON" } });
    return;
  }
  const tooLarge = (err as { type?: string })?.type === "entity.too.large";
  if (tooLarge) {
    res.status(413).json({ status: "error", data: { message: "Request body is too large" } });
    return;
  }
  logger.error({ err, method: req.method, url: req.originalUrl }, "unhandled server error");
  res.status(500).json({ status: "error", data: { message: "Internal server error" } });
});

const startServer = async (): Promise<void> => {
  await configureDatabase();
  const server = app.listen(apiConfig.port, () => logger.info({ port: apiConfig.port }, "api listening"));

  let stopping = false;
  const shutdown = (signal: string): void => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, "api shutting down");
    const forceExit = setTimeout(() => process.exit(1), 15_000);
    forceExit.unref();
    server.close(async () => {
      await config.disconnectDatabase();
      process.exit(0);
    });
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

startServer().catch((error: unknown) => {
  logger.fatal({ err: error }, "api failed to start");
  process.exit(1);
});

