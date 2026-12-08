import responseLib from "response-lib";
import { asyncHandler } from "utils";
import { statsService } from "@/services/stats.service";

const MAX_DAYS = 90;

export const statsControllers = () => {
  const getFunnel = asyncHandler(async (req, res) => {
    const requested = Number(req.query.days ?? 7);
    const days = Number.isFinite(requested) && requested > 0 ? Math.min(MAX_DAYS, Math.floor(requested)) : 7;
    const stats = await statsService().getFunnel(res.locals.accountId as string, days);
    return void responseLib.sendResponse(res, stats, null, 200);
  });

  return { getFunnel };
};
