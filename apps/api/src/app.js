import cookieParser from "cookie-parser"
import cors from "cors"
import express from "express"
import helmet from "helmet"
import { pinoHttp } from "pino-http"
import { env } from "./config/env.js"
import { logger } from "./config/logger.js"
import { mountSwagger } from "./docs/openapi.js"
import { httpMetrics, metricsHandler } from "./metrics/prometheus.js"
import { errorHandler } from "./middleware/errorHandler.js"
import { notFound } from "./middleware/notFound.js"
import { requestId } from "./middleware/requestId.js"
import { createRouter } from "./routes/index.js"
import { webhooksRoutes } from "./routes/webhooks.routes.js"

const httpLogSerializers = {
  req: (req) => ({ id: req.id, method: req.method, url: req.url }),
  res: (res) => ({ statusCode: res.statusCode })
}

const helmetOptions = {
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } }
}

function logLevel(_req, res, error) {
  if (error || res.statusCode >= 500) {
    return "error"
  }
  return res.statusCode >= 400 ? "warn" : "info"
}

export function createApp() {
  const app = express()
  app.set("trust proxy", env.TRUST_PROXY ? 1 : false)
  app.use(requestId)
  app.use(httpMetrics)
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      customLogLevel: logLevel,
      serializers: httpLogSerializers,
      autoLogging: { ignore: (req) => req.url === "/api/health" }
    })
  )
  app.use(helmet(helmetOptions))
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
  app.use("/api", webhooksRoutes)
  app.use(express.json({ limit: "1mb" }))
  app.use(cookieParser())
  app.use("/api", createRouter())
  app.get("/metrics", metricsHandler)
  mountSwagger(app)
  app.use(notFound)
  app.use(errorHandler)
  return app
}

export default createApp()
