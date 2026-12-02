import { createTrustBody, idParam, trustQuery, updateTrustBody } from "@prism/shared"
import { Router } from "express"
import * as trust from "../controllers/trust.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"
import { validate } from "../middleware/validate.js"

export const trustRoutes = Router()

trustRoutes.use("/trust", requireAuth, requireRole("ADMIN"))

trustRoutes.get("/trust", validate({ query: trustQuery }), trust.list)
trustRoutes.post("/trust", validate({ body: createTrustBody }), trust.create)
trustRoutes.patch("/trust/:id", validate({ params: idParam, body: updateTrustBody }), trust.update)
trustRoutes.delete("/trust/:id", validate({ params: idParam }), trust.remove)
