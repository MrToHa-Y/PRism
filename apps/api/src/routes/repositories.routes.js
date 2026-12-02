import {
  createRepositoryBody,
  idParam,
  repositoriesQuery,
  updateRepositoryBody
} from "@prism/shared"
import { Router } from "express"
import * as repositories from "../controllers/repositories.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"
import { validate } from "../middleware/validate.js"

export const repositoriesRoutes = Router()

repositoriesRoutes.use("/repositories", requireAuth)

repositoriesRoutes.get("/repositories", validate({ query: repositoriesQuery }), repositories.list)
repositoriesRoutes.post(
  "/repositories",
  validate({ body: createRepositoryBody }),
  repositories.create
)
repositoriesRoutes.get("/repositories/:id", validate({ params: idParam }), repositories.getById)
repositoriesRoutes.patch(
  "/repositories/:id",
  validate({ params: idParam, body: updateRepositoryBody }),
  repositories.update
)
repositoriesRoutes.delete(
  "/repositories/:id",
  requireRole("ADMIN"),
  validate({ params: idParam }),
  repositories.remove
)
