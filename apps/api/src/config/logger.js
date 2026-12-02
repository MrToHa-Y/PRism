import pino from "pino"
import { env } from "./env.js"

export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "password",
  "passwordHash",
  "token",
  "refreshToken",
  "*.password",
  "*.passwordHash",
  "*.token",
  "*.refreshToken"
]

const prettyTransport = {
  target: "pino-pretty",
  options: { colorize: true, translateTime: "SYS:HH:MM:ss", ignore: "pid,hostname" }
}

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  redact: { paths: REDACT_PATHS, censor: "[скрыто]" },
  transport: env.NODE_ENV === "development" ? prettyTransport : undefined
})
