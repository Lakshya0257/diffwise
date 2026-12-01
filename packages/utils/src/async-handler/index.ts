import type { NextFunction, Request, Response } from "express";
import { logger } from "../logger";

export const asyncHandler =
  (
    fn: (
      req: Request<Record<string, string>>,
      res: Response,
      next: NextFunction,
    ) => Promise<void | Response>,
  ) =>
  (req: Request<Record<string, string>>, res: Response, next: NextFunction) => {
    fn(req, res, next).catch((err: unknown) => {
      logger.error(
        { err, method: req.method, url: req.originalUrl },
        err instanceof Error ? err.message : "Unhandled controller error",
      );
      if (res.headersSent) return;
      res.status(500).json({
        status: "error",
        data: { message: "Internal server error" },
      });
    });
  };
