import { z } from "../zod.js"
import { TRUST_STATUSES } from "../constants/enums.js"
import { githubLogin, isoDate, paginationQuery } from "./common.js"
import { publicUser } from "./user.js"

const reason = z
  .string()
  .trim()
  .min(3, { message: "Причина — от 3 символов" })
  .max(300, { message: "Причина — до 300 символов" })

export const createTrustBody = z
  .object({ login: githubLogin, status: z.enum(TRUST_STATUSES), reason })
  .strict()
  .openapi("CreateTrustBody")

export const updateTrustBody = z
  .object({ status: z.enum(TRUST_STATUSES).optional(), reason: reason.optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "Нет полей для изменения" })
  .openapi("UpdateTrustBody")

export const trustQuery = paginationQuery.extend({ status: z.enum(TRUST_STATUSES).optional() })

export const trustItem = z
  .object({
    id: z.number().int(),
    login: z.string(),
    status: z.enum(TRUST_STATUSES),
    reason: z.string(),
    createdBy: publicUser.nullable(),
    createdAt: isoDate,
    updatedAt: isoDate
  })
  .openapi("TrustItem")
