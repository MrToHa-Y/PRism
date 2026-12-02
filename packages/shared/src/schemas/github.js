import { z } from "../zod.js"

export const installUrlResponse = z
  .object({
    url: z.url().openapi({
      example: "https://github.com/apps/prism-slop-detector/installations/new?state=eyJhbGciOi..."
    })
  })
  .openapi("InstallUrlResponse")

export const githubCallbackQuery = z.object({
  installation_id: z.coerce.number().int().positive().optional(),
  setup_action: z.enum(["install", "update", "request"]).optional(),
  state: z.string().max(2048).optional()
})

export const webhookAccepted = z.object({ analysisId: z.number().int() }).openapi("WebhookAccepted")

export const webhookResult = z
  .object({
    duplicate: z.boolean().optional(),
    analysisId: z.number().int().optional(),
    ignored: z.string().optional().openapi({ example: "repository_not_connected" }),
    linked: z.number().int().optional(),
    unlinked: z.number().int().optional(),
    pong: z.boolean().optional(),
    hookId: z.number().int().nullable().optional()
  })
  .openapi("WebhookResult")
