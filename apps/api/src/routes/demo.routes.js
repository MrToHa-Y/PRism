import { idParam } from "@prism/shared"
import { Router } from "express"
import * as demo from "../controllers/demo.controller.js"
import { validate } from "../middleware/validate.js"

export const demoRoutes = Router()

demoRoutes.get("/demo/analyses", demo.list)
demoRoutes.get("/demo/analyses/:id", validate({ params: idParam }), demo.getById)
