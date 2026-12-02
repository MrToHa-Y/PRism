import { Router } from "express"
import * as system from "../controllers/system.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"

export const systemRoutes = Router()

systemRoutes.get("/health", system.health)
systemRoutes.get("/ready", system.ready)
systemRoutes.get("/config", system.config)
systemRoutes.get("/system/status", requireAuth, requireRole("ADMIN"), system.status)
