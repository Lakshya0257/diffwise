import { Router, type Router as ExpressRouter } from "express";
import { statsControllers } from "@/controllers/stats.controller";

export const statsRoutes = (): ExpressRouter => {
  const router = Router();
  const controllers = statsControllers();

  router.get("/funnel", controllers.getFunnel);

  return router;
};
