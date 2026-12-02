import { Router } from "express"
import { apiLimiter } from "../middleware/rateLimit.js"
import { authRoutes } from "./auth.routes.js"
import { systemRoutes } from "./system.routes.js"
import { usersRoutes } from "./users.routes.js"

export function createRouter() {
  const router = Router()
  router.use(apiLimiter)
  router.use(systemRoutes)
  router.use(authRoutes)
  router.use(usersRoutes)
  return router
}
