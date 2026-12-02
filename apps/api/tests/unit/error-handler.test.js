import { z } from "@prism/shared"
import { describe, expect, it, vi } from "vitest"
import { errorHandler, toErrorShape } from "../../src/middleware/errorHandler.js"
import { conflict, HttpError } from "../../src/utils/HttpError.js"

function prismaError(code, extra = {}) {
  return Object.assign(new Error("prisma"), {
    name: "PrismaClientKnownRequestError",
    code,
    ...extra
  })
}

function namedError(name) {
  return Object.assign(new Error(name), { name })
}

function mockResponse() {
  const res = { headersSent: false }
  res.status = vi.fn(() => res)
  res.json = vi.fn(() => res)
  return res
}

describe("toErrorShape", () => {
  it("HttpError сохраняет статус, код и details", () => {
    const shape = toErrorShape(conflict("EMAIL_TAKEN", "Email уже занят", [{ path: "email" }]))
    expect(shape).toEqual({
      status: 409,
      code: "EMAIL_TAKEN",
      message: "Email уже занят",
      details: [{ path: "email" }]
    })
  })

  it("ZodError превращается в 400 VALIDATION_ERROR с путями полей", () => {
    const result = z.object({ user: z.object({ email: z.email("Некорректный email") }) })
    const error = result.safeParse({ user: { email: "nope" } }).error
    expect(toErrorShape(error)).toEqual({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Некорректные данные",
      details: [{ path: "user.email", message: "Некорректный email" }]
    })
  })

  it("битый JSON и слишком большое тело дают 400", () => {
    expect(toErrorShape({ type: "entity.parse.failed" })).toMatchObject({
      status: 400,
      code: "INVALID_JSON"
    })
    expect(toErrorShape({ type: "entity.too.large" })).toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR"
    })
  })

  it("ошибки JWT дают 401", () => {
    expect(toErrorShape(namedError("TokenExpiredError"))).toMatchObject({
      status: 401,
      code: "TOKEN_EXPIRED"
    })
    expect(toErrorShape(namedError("JsonWebTokenError"))).toMatchObject({
      status: 401,
      code: "UNAUTHORIZED"
    })
  })

  it("маппит коды Prisma", () => {
    expect(toErrorShape(prismaError("P2002", { meta: { target: ["email"] } }))).toEqual({
      status: 409,
      code: "CONFLICT",
      message: "Такая запись уже существует",
      details: [{ path: "email", message: "Значение уже занято" }]
    })
    expect(
      toErrorShape(prismaError("P2002", { meta: { target: "User_email_key" } })).details
    ).toEqual([{ path: "User_email_key", message: "Значение уже занято" }])
    expect(toErrorShape(prismaError("P2002")).details).toEqual([])
    expect(toErrorShape(prismaError("P2003"))).toMatchObject({
      status: 409,
      code: "CONFLICT_RELATION"
    })
    expect(toErrorShape(prismaError("P2025"))).toMatchObject({ status: 404, code: "NOT_FOUND" })
    expect(toErrorShape(prismaError("P1001"))).toMatchObject({
      status: 503,
      code: "DB_UNAVAILABLE"
    })
    expect(toErrorShape(prismaError("P2999"))).toMatchObject({
      status: 500,
      code: "INTERNAL_ERROR"
    })
  })

  it("ошибка подключения Prisma даёт 503", () => {
    const error = Object.assign(new Error("down"), {
      name: "PrismaClientInitializationError",
      errorCode: "P1001"
    })
    expect(toErrorShape(error)).toMatchObject({ status: 503, code: "DB_UNAVAILABLE" })
  })

  it("всё прочее — 500 без технических деталей", () => {
    const shape = toErrorShape(new Error("connection string postgres://secret"))
    expect(shape).toMatchObject({ status: 500, code: "INTERNAL_ERROR" })
    expect(shape.message).not.toContain("secret")
    expect(toErrorShape(undefined)).toMatchObject({ status: 500 })
  })
})

describe("errorHandler", () => {
  it("отвечает в едином формате с requestId и без пустых details", () => {
    const res = mockResponse()
    errorHandler(
      new HttpError(404, "NOT_FOUND", "Не найдено"),
      { id: "req-12345678" },
      res,
      vi.fn()
    )
    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: "NOT_FOUND", message: "Не найдено", requestId: "req-12345678" }
    })
  })

  it("пишет 500 в лог запроса", () => {
    const res = mockResponse()
    const log = { error: vi.fn() }
    const error = new Error("boom")
    errorHandler(error, { id: "req-12345678", log }, res, vi.fn())
    expect(log.error).toHaveBeenCalledWith(
      { err: error, requestId: "req-12345678" },
      "Ошибка INTERNAL_ERROR"
    )
    expect(res.status).toHaveBeenCalledWith(500)
  })

  it("если заголовки уже отправлены, передаёт ошибку дальше", () => {
    const res = mockResponse()
    res.headersSent = true
    const next = vi.fn()
    const error = new Error("late")
    errorHandler(error, { id: "req-12345678" }, res, next)
    expect(next).toHaveBeenCalledWith(error)
    expect(res.status).not.toHaveBeenCalled()
  })
})
