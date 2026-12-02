import { statsQuery } from "@prism/shared"
import { Router } from "express"
import * as stats from "../controllers/stats.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"
import { validate } from "../middleware/validate.js"

export const statsRoutes = Router()

statsRoutes.use("/stats", requireAuth)

statsRoutes.get("/stats/overview", validate({ query: statsQuery }), stats.overview)
statsRoutes.get("/stats/trends", validate({ query: statsQuery }), stats.trends)
statsRoutes.get("/stats/rules", requireRole("ADMIN"), stats.rulesPrecision)
