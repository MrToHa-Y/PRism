import { loginParam } from "@prism/shared"
import { Router } from "express"
import * as contributors from "../controllers/contributors.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { validate } from "../middleware/validate.js"

export const contributorsRoutes = Router()

contributorsRoutes.get(
  "/contributors/:login",
  requireAuth,
  validate({ params: loginParam }),
  contributors.getByLogin
)
