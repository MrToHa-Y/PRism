import { auditQuery } from "@prism/shared"
import { Router } from "express"
import * as audit from "../controllers/audit.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"
import { validate } from "../middleware/validate.js"

export const auditRoutes = Router()

auditRoutes.get(
  "/audit",
  requireAuth,
  requireRole("ADMIN"),
  validate({ query: auditQuery }),
  audit.list
)
