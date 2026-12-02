import { z } from "../zod.js"
import { isoDate, paginationQuery } from "./common.js"
import { publicUser } from "./user.js"

export const AUDIT_ACTIONS = [
  "analysis.decision",
  "analysis.delete",
  "analysis.rerun",
  "rule.update",
  "trust.create",
  "trust.update",
  "trust.delete",
  "user.role_change",
  "repository.create",
  "repository.update",
  "repository.delete",
  "github.installation",
  "auth.logout_all",
  "auth.password_change",
  "auth.token_reuse",
  "system.retention"
]

export const AUDIT_ENTITIES = ["Analysis", "Rule", "TrustEntry", "User", "Repository", "System"]

export const auditQuery = paginationQuery.extend({
  actorId: z.coerce.number().int().positive().optional(),
  action: z.enum(AUDIT_ACTIONS).optional(),
  entity: z.enum(AUDIT_ENTITIES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional()
})

export const auditItem = z
  .object({
    id: z.number().int(),
    action: z.enum(AUDIT_ACTIONS),
    entity: z.enum(AUDIT_ENTITIES),
    entityId: z.string(),
    before: z.record(z.string(), z.unknown()).nullable(),
    after: z.record(z.string(), z.unknown()).nullable(),
    requestId: z.string().nullable(),
    createdAt: isoDate,
    actor: publicUser.nullable()
  })
  .openapi("AuditItem")
