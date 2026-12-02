import { idParam, updateProfileBody, updateRoleBody, usersQuery } from "@prism/shared"
import { Router } from "express"
import * as users from "../controllers/users.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireRole } from "../middleware/requireRole.js"
import { validate } from "../middleware/validate.js"

export const usersRoutes = Router()

usersRoutes.get(
  "/users",
  requireAuth,
  requireRole("ADMIN"),
  validate({ query: usersQuery }),
  users.list
)
usersRoutes.patch("/users/me", requireAuth, validate({ body: updateProfileBody }), users.updateMe)
usersRoutes.patch(
  "/users/:id/role",
  requireAuth,
  requireRole("ADMIN"),
  validate({ params: idParam, body: updateRoleBody }),
  users.updateRole
)
