import { Router } from "express"
import { apiLimiter } from "../middleware/rateLimit.js"
import { analysesRoutes } from "./analyses.routes.js"
import { auditRoutes } from "./audit.routes.js"
import { authRoutes } from "./auth.routes.js"
import { contributorsRoutes } from "./contributors.routes.js"
import { demoRoutes } from "./demo.routes.js"
import { githubRoutes } from "./github.routes.js"
import { repositoriesRoutes } from "./repositories.routes.js"
import { rulesRoutes } from "./rules.routes.js"
import { searchRoutes } from "./search.routes.js"
import { statsRoutes } from "./stats.routes.js"
import { systemRoutes } from "./system.routes.js"
import { trustRoutes } from "./trust.routes.js"
import { usersRoutes } from "./users.routes.js"

export function createRouter() {
  const router = Router()
  router.use(apiLimiter)
  router.use(systemRoutes)
  router.use(authRoutes)
  router.use(usersRoutes)
  router.use(analysesRoutes)
  router.use(repositoriesRoutes)
  router.use(rulesRoutes)
  router.use(trustRoutes)
  router.use(statsRoutes)
  router.use(contributorsRoutes)
  router.use(searchRoutes)
  router.use(demoRoutes)
  router.use(auditRoutes)
  router.use(githubRoutes)
  return router
}
