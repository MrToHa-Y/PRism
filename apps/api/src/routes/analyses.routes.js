import {
  commentQuery,
  createAnalysisBody,
  decisionBody,
  idParam,
  listAnalysesQuery
} from "@prism/shared"
import { Router } from "express"
import * as analyses from "../controllers/analyses.controller.js"
import { analysesLimiter } from "../middleware/rateLimit.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { validate } from "../middleware/validate.js"

export const analysesRoutes = Router()

analysesRoutes.use("/analyses", requireAuth)

analysesRoutes.get("/analyses", validate({ query: listAnalysesQuery }), analyses.list)
analysesRoutes.post(
  "/analyses",
  analysesLimiter,
  validate({ body: createAnalysisBody }),
  analyses.create
)
analysesRoutes.get("/analyses/:id", validate({ params: idParam }), analyses.getById)
analysesRoutes.patch(
  "/analyses/:id",
  validate({ params: idParam, body: decisionBody }),
  analyses.decide
)
analysesRoutes.delete("/analyses/:id", validate({ params: idParam }), analyses.remove)
analysesRoutes.post("/analyses/:id/rerun", validate({ params: idParam }), analyses.rerun)
analysesRoutes.get("/analyses/:id/history", validate({ params: idParam }), analyses.history)
analysesRoutes.get(
  "/analyses/:id/comment",
  validate({ params: idParam, query: commentQuery }),
  analyses.comment
)
