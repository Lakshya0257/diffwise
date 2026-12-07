import type { NextFunction, Request, Response } from "express";
import responseLib from "response-lib";
import { logger } from "utils";
import { apiKeyService } from "@/services/api-key.service";

export const apiKeyAuthMiddleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rawApiKey = req.header("x-api-key") ?? req.header("authorization")?.replace(/^Bearer\s+/i, "");
    if (!rawApiKey) {
      return void responseLib.sendResponse(res, null, "Send your API key in the x-api-key header", 401);
    }
    const apiKey = await apiKeyService().getActiveApiKey(rawApiKey);
    if (!apiKey) {
      return void responseLib.sendResponse(res, null, "Invalid API key", 401);
    }
    res.locals.accountId = apiKey.accountId;
    apiKeyService()
      .markApiKeyUsed(apiKey.id)
      .catch((error: unknown) => logger.warn({ err: error }, "failed to mark api key used"));
    return next();
  } catch (error) {
    return next(error);
  }
};
