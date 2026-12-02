import { githubCallbackQuery } from "@prism/shared"
import { Router } from "express"
import * as github from "../controllers/github.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { requireFlag } from "../middleware/requireFlag.js"
import { validate } from "../middleware/validate.js"

export const githubRoutes = Router()

const app = requireFlag("GITHUB_APP")

githubRoutes.get("/github/install-url", app, requireAuth, github.installUrl)
githubRoutes.get("/github/callback", app, validate({ query: githubCallbackQuery }), github.callback)
