import { plainToInstance } from "class-transformer";
import { validate, type ValidationError } from "class-validator";
import type { NextFunction, Request, Response } from "express";
import responseLib from "response-lib";

type DtoClass = new () => object;

const flatten = (errors: ValidationError[]): string[] =>
  errors.flatMap((error) => [...Object.values(error.constraints ?? {}), ...flatten(error.children ?? [])]);

export const validationMiddleware = (dtoClass: DtoClass) => {
  return async (req: Request<Record<string, string>>, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (req.body === undefined || req.body === null || typeof req.body !== "object") {
        return void responseLib.sendResponse(res, null, "Request body is missing. Send a JSON body with Content-Type: application/json", 400);
      }
      const dto = plainToInstance(dtoClass, req.body);
      const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
      if (errors.length > 0) {
        return void responseLib.sendResponse(res, null, `Validation failed: ${flatten(errors).join(", ")}`, 400);
      }
      req.body = dto;
      next();
    } catch (error) {
      next(error);
    }
  };
};
