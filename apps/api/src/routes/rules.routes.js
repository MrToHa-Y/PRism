import { idParam, simulateBody, updateRuleBody } from "@prism/shared"
import { Router } from "express"
import * as rules from "../controllers/rules.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"
import { validate } from "../middleware/validate.js"

export const rulesRoutes = Router()

rulesRoutes.get("/rules", rules.list)
rulesRoutes.post(
  "/rules/simulate",
  requireAuth,
  requireRole("ADMIN"),
  validate({ body: simulateBody }),
  rules.simulate
)
rulesRoutes.get("/rules/:id", validate({ params: idParam }), rules.getById)
rulesRoutes.patch(
  "/rules/:id",
  requireAuth,
  requireRole("ADMIN"),
  validate({ params: idParam, body: updateRuleBody }),
  rules.update
)
