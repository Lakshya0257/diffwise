import { Router, type Router as ExpressRouter } from "express";
import { eventControllers } from "@/controllers/event.controller";

export const eventRoutes = (): ExpressRouter => {
  const router = Router();
  const controllers = eventControllers();

  router.get("/", controllers.listEvents);

  return router;
};
