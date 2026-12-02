import { z } from "../zod.js"
import { FLAG_NAMES } from "../constants/flags.js"
import { isoDate } from "./common.js"

const flags = z.object(Object.fromEntries(FLAG_NAMES.map((name) => [name, z.boolean()])))

const githubMode = z.enum(["live", "fixtures"])

export const healthResponse = z
  .object({ status: z.literal("ok"), version: z.string(), uptimeSeconds: z.number().int() })
  .openapi("HealthResponse")

export const readyResponse = z
  .object({
    status: z.enum(["ready", "not_ready"]),
    db: z.enum(["ok", "down"]),
    redis: z.enum(["ok", "down", "disabled"])
  })
  .openapi("ReadyResponse")

export const configResponse = z
  .object({
    flags,
    githubMode,
    version: z.string(),
    demoMode: z.boolean(),
    appSlug: z.string().nullable()
  })
  .openapi("ConfigResponse")

const queueCounts = z
  .object({
    waiting: z.number().int(),
    active: z.number().int(),
    delayed: z.number().int(),
    failed: z.number().int(),
    completed: z.number().int()
  })
  .partial()

const rateWindow = z.object({
  remaining: z.number().int(),
  limit: z.number().int(),
  resetAt: isoDate.nullable()
})

export const systemStatusResponse = z
  .object({
    version: z.string(),
    engineVersion: z.string(),
    uptimeSeconds: z.number().int(),
    githubMode,
    flags,
    db: z.enum(["ok", "down"]),
    redis: z.enum(["ok", "down", "disabled"]),
    queues: z.record(z.string(), queueCounts),
    failedLastHour: z.number().int(),
    webhooks: z.array(
      z.object({
        deliveryId: z.string(),
        event: z.string(),
        action: z.string().nullable(),
        repo: z.string().nullable(),
        result: z.string(),
        status: z.number().int(),
        at: isoDate
      })
    ),
    githubRateLimit: z.object({ core: rateWindow.nullable(), search: rateWindow.nullable() }),
    llmUsage: z.object({
      provider: z.string(),
      model: z.string().nullable(),
      today: z.number().int(),
      limit: z.number().int()
    })
  })
  .openapi("SystemStatusResponse")
