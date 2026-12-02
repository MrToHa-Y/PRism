import { searchQuery } from "@prism/shared"
import { Router } from "express"
import * as search from "../controllers/search.controller.js"
import { requireAuth } from "../middleware/requireAuth.js"
import { validate } from "../middleware/validate.js"

export const searchRoutes = Router()

searchRoutes.get("/search", requireAuth, validate({ query: searchQuery }), search.search)
