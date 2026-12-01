import type { Response } from "express";
import validatorUtils from "./utils/validator.util";
import { HttpResponseStatus } from "./enum/response-status";

export { HttpResponseStatus } from "./enum/response-status";
export { HttpRequestMethod } from "./enum/status";

const SUCCESS_STATUSES = new Set<number>([
  HttpResponseStatus.OK,
  HttpResponseStatus.CREATED,
  HttpResponseStatus.ACCEPTED,
]);

function sendResponse(res: Response, data: unknown, error: unknown, status: number): void {
  if (validatorUtils.isEmpty(res) || validatorUtils.isEmpty(status)) {
    throw new Error("Cannot validate res/status arguments");
  }
  if (!validatorUtils.checkValueExistsInEnum(status, HttpResponseStatus)) {
    throw new Error("Invalid response status passed");
  }
  if (status === HttpResponseStatus.NO_CONTENT) {
    res.status(status).end();
    return;
  }
  if (SUCCESS_STATUSES.has(status)) {
    if (data === undefined || data === null) {
      throw new Error("Please provide data to send");
    }
    res.status(status).json({ status: "success", data });
    return;
  }
  res.status(status).json({
    status: "error",
    data: { message: error ?? "Something went wrong" },
  });
}

export default {
  sendResponse,
};
