import { z } from "../zod.js"
import { ERROR_CODES } from "../constants/enums.js"
import { PR_URL_PATTERN } from "../utils/parsePrUrl.js"

export const isoDate = z.iso
  .datetime({ offset: true })
  .openapi({ example: "2026-12-02T14:32:00.000Z" })

export const idParam = z
  .object({
    id: z.coerce.number().int().positive().openapi({ example: 42 })
  })
  .openapi("IdParam")

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1).openapi({ example: 1 }),
  limit: z.coerce.number().int().min(1).max(100).default(25).openapi({ example: 25 })
})

export const paginatedMeta = z
  .object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int()
  })
  .openapi("PaginatedMeta")

export function paginated(item, name) {
  return z.object({ data: z.array(item), meta: paginatedMeta }).openapi(name)
}

export const errorResponse = z
  .object({
    error: z.object({
      code: z.enum(ERROR_CODES).openapi({ example: "VALIDATION_ERROR" }),
      message: z.string().openapi({ example: "Некорректные данные" }),
      details: z
        .array(z.object({ path: z.string(), message: z.string() }).catchall(z.unknown()))
        .optional(),
      requestId: z.string().openapi({ example: "9b1c6a52-7f1e-4c55-9d0b-6c1f2a0e7d31" })
    })
  })
  .openapi("ErrorResponse")

export const prUrl = z
  .string()
  .trim()
  .regex(PR_URL_PATTERN, {
    message: "Ожидается ссылка вида https://github.com/owner/repo/pull/123"
  })
  .openapi({ example: "https://github.com/openfield/tinyparse/pull/427" })

export const githubLogin = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/, {
    message: "Некорректный логин GitHub"
  })
  .openapi({ example: "code-helper-2026" })

export const repoFullName = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/, {
    message: "Ожидается имя вида owner/repo"
  })
  .openapi({ example: "openfield/tinyparse" })

export const csvEnum = (values) =>
  z
    .union([z.string(), z.array(z.string())])
    .transform((value) =>
      (Array.isArray(value) ? value : value.split(","))
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean)
    )
    .pipe(z.array(z.enum(values)).min(1))
