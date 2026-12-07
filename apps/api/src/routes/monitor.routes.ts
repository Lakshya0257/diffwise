import { Router, type Router as ExpressRouter } from "express";
import { monitorControllers } from "@/controllers/monitor.controller";
import { CreateMonitorDto, UpdateMonitorDto } from "@/dto/monitor.dto";
import { validationMiddleware } from "@/middleware/validation.middleware";

export const monitorRoutes = (): ExpressRouter => {
  const router = Router();
  const controllers = monitorControllers();

  router.post("/", validationMiddleware(CreateMonitorDto), controllers.createMonitor);
  router.get("/", controllers.listMonitors);
  router.get("/:id", controllers.getMonitor);
  router.patch("/:id", validationMiddleware(UpdateMonitorDto), controllers.updateMonitor);
  router.delete("/:id", controllers.deleteMonitor);
  router.get("/:id/events", controllers.listMonitorEvents);

  return router;
};
