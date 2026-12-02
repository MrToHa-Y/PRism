import { Router } from "express"
import * as system from "../controllers/system.controller.js"

export const systemRoutes = Router()

systemRoutes.get("/health", system.health)
systemRoutes.get("/ready", system.ready)
systemRoutes.get("/config", system.config)
