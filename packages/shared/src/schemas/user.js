import { z } from "../zod.js"
import { ROLES } from "../constants/enums.js"
import { isoDate, paginationQuery } from "./common.js"

export const personName = z
  .string()
  .trim()
  .min(2, { message: "Имя — от 2 символов" })
  .max(60, { message: "Имя — до 60 символов" })

export const publicUser = z
  .object({
    id: z.number().int(),
    email: z.email(),
    name: z.string(),
    role: z.enum(ROLES),
    githubLogin: z.string().nullable(),
    lastLoginAt: isoDate.nullable(),
    createdAt: isoDate
  })
  .openapi("PublicUser")

export const userAdminItem = publicUser
  .extend({ analysesCount: z.number().int() })
  .openapi("UserAdminItem")

export const updateRoleBody = z
  .object({ role: z.enum(ROLES) })
  .strict()
  .openapi("UpdateRoleBody")

export const updateProfileBody = z
  .object({ name: personName })
  .strict()
  .openapi("UpdateProfileBody")

export const usersQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional()
})
