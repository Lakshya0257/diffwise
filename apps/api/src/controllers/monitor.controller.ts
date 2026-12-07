import type { Response } from "express";
import responseLib from "response-lib";
import { asyncHandler } from "utils";
import type { CreateMonitorDto, UpdateMonitorDto } from "@/dto/monitor.dto";
import { toMonitorView } from "@/mappers/monitor.mapper";
import { eventService } from "@/services/event.service";
import { monitorService } from "@/services/monitor.service";
import { decodeCursor, isUuid, parseLimit } from "@/utils/pagination";
import { ServiceError } from "@/utils/service-error";

const accountOf = (res: Response): string => res.locals.accountId as string;

const handleServiceError = (res: Response, error: unknown): boolean => {
  if (!(error instanceof ServiceError)) return false;
  responseLib.sendResponse(res, null, error.message, error.status);
  return true;
};

export const monitorControllers = () => {
  const createMonitor = asyncHandler(async (req, res) => {
    const body = req.body as CreateMonitorDto;
    try {
      const monitor = await monitorService().createMonitor(accountOf(res), body);
      return void responseLib.sendResponse(res, monitor, null, 201);
    } catch (error) {
      if (handleServiceError(res, error)) return;
      throw error;
    }
  });

  const listMonitors = asyncHandler(async (req, res) => {
    const cursor = decodeCursor(req.query.cursor);
    if (req.query.cursor && !cursor) {
      return void responseLib.sendResponse(res, null, "cursor is not valid", 400);
    }
    const page = await monitorService().listMonitors(accountOf(res), parseLimit(req.query.limit), cursor);
    return void responseLib.sendResponse(res, page, null, 200);
  });

  const getMonitor = asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isUuid(id)) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    const monitor = await monitorService().getMonitor(accountOf(res), id);
    if (!monitor) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    return void responseLib.sendResponse(res, toMonitorView(monitor), null, 200);
  });

  const updateMonitor = asyncHandler(async (req, res) => {
    const id = req.params.id;
    const body = req.body as UpdateMonitorDto;
    if (!isUuid(id)) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    const monitor = await monitorService().updateStatus(accountOf(res), id, body.status);
    if (!monitor) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    return void responseLib.sendResponse(res, monitor, null, 200);
  });

  const deleteMonitor = asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isUuid(id)) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    const deleted = await monitorService().deleteMonitor(accountOf(res), id);
    if (!deleted) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    return void responseLib.sendResponse(res, { id, deleted: true }, null, 200);
  });

  const listMonitorEvents = asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isUuid(id)) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    const monitor = await monitorService().getMonitor(accountOf(res), id);
    if (!monitor) return void responseLib.sendResponse(res, null, "Monitor not found", 404);
    const cursor = decodeCursor(req.query.cursor);
    if (req.query.cursor && !cursor) {
      return void responseLib.sendResponse(res, null, "cursor is not valid", 400);
    }
    const page = await eventService().listForMonitor(accountOf(res), id, parseLimit(req.query.limit), cursor);
    return void responseLib.sendResponse(res, page, null, 200);
  });

  return { createMonitor, listMonitors, getMonitor, updateMonitor, deleteMonitor, listMonitorEvents };
};
