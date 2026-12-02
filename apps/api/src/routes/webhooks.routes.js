import { Router } from "express"
import * as webhooks from "../controllers/webhooks.controller.js"
import { requireFlag } from "../middleware/requireFlag.js"
import { webhookRaw } from "../middleware/webhookRaw.js"

export const webhooksRoutes = Router()

webhooksRoutes.post("/webhooks/github", requireFlag("GITHUB_APP"), webhookRaw, webhooks.receive)
