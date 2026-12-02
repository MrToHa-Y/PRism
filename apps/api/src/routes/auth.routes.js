import { changePasswordBody, familyIdParam, loginBody, registerBody } from "@prism/shared"
import { Router } from "express"
import * as auth from "../controllers/auth.controller.js"
import { originCheck } from "../middleware/originCheck.js"
import { loginLimiter, registerLimiter } from "../middleware/rateLimit.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireFlag } from "../middleware/requireFlag.js"
import { validate } from "../middleware/validate.js"

export const authRoutes = Router()

const sessions = requireFlag("AUTH_REFRESH")

authRoutes.post("/auth/register", registerLimiter, validate({ body: registerBody }), auth.register)
authRoutes.post("/auth/login", loginLimiter, validate({ body: loginBody }), auth.login)
authRoutes.post("/auth/demo-login", requireFlag("DEMO_MODE"), loginLimiter, auth.demoLogin)
authRoutes.get("/auth/me", requireAuth, auth.me)
authRoutes.post("/auth/refresh", sessions, originCheck, auth.refresh)
authRoutes.post("/auth/logout", sessions, originCheck, auth.logout)
authRoutes.post("/auth/logout-all", sessions, requireAuth, auth.logoutAll)
authRoutes.get("/auth/sessions", sessions, requireAuth, auth.listSessions)
authRoutes.delete(
  "/auth/sessions/:familyId",
  sessions,
  requireAuth,
  validate({ params: familyIdParam }),
  auth.revokeSession
)
authRoutes.patch(
  "/auth/password",
  requireAuth,
  validate({ body: changePasswordBody }),
  auth.changePassword
)
