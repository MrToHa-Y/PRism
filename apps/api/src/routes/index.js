import { Router } from "express"
import { systemRoutes } from "./system.routes.js"

export function createRouter() {
  const router = Router()
  router.use(systemRoutes)
  return router
}
