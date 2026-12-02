import { z } from "../zod.js"
import { isoDate } from "./common.js"
import { personName, publicUser } from "./user.js"

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: "Некорректный email" }).max(254))
  .openapi({ example: "maintainer@prism.local" })

export const password = z
  .string()
  .min(8, { message: "Пароль — от 8 символов" })
  .max(72, { message: "Пароль — до 72 символов" })
  .regex(/\p{L}/u, { message: "Пароль должен содержать букву" })
  .regex(/\d/, { message: "Пароль должен содержать цифру" })
  .openapi({ example: "Demo12345!" })

export const registerBody = z
  .object({ email, name: personName, password })
  .strict()
  .openapi("RegisterBody")

export const loginBody = z
  .object({ email, password: z.string().min(1).max(72) })
  .strict()
  .openapi("LoginBody")

export const changePasswordBody = z
  .object({ currentPassword: z.string().min(1).max(72), newPassword: password })
  .strict()
  .refine((body) => body.currentPassword !== body.newPassword, {
    message: "Новый пароль должен отличаться от текущего",
    path: ["newPassword"]
  })
  .openapi("ChangePasswordBody")

export const tokenResponse = z
  .object({
    accessToken: z.string(),
    tokenType: z.literal("Bearer"),
    expiresIn: z.number().int().openapi({ example: 900 }),
    user: publicUser
  })
  .openapi("TokenResponse")

export const sessionItem = z
  .object({
    familyId: z.string(),
    userAgent: z.string().nullable(),
    ip: z.string().nullable().openapi({ example: "192.168.1.x" }),
    createdAt: isoDate,
    lastUsedAt: isoDate,
    current: z.boolean()
  })
  .openapi("SessionItem")

export const meResponse = publicUser.openapi("MeResponse")

export const familyIdParam = z
  .object({
    familyId: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .openapi({ example: "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b" })
  })
  .strict()
