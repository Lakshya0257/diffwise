import responseLib from "response-lib";
import { asyncHandler } from "utils";
import { eventService } from "@/services/event.service";
import { decodeCursor, parseLimit } from "@/utils/pagination";

export const eventControllers = () => {
  const listEvents = asyncHandler(async (req, res) => {
    const rawAfter = typeof req.query.after === "string" && req.query.after.length > 0 ? req.query.after : null;
    const after = decodeCursor(rawAfter);
    if (rawAfter && !after) {
      return void responseLib.sendResponse(res, null, "after is not a valid cursor", 400);
    }
    const page = await eventService().listSince(res.locals.accountId as string, parseLimit(req.query.limit), after, rawAfter);
    return void responseLib.sendResponse(res, page, null, 200);
  });

  return { listEvents };
};
