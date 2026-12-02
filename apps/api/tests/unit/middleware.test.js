import { z } from "@prism/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { flags } from "../../src/config/flags.js"
import { notFound } from "../../src/middleware/notFound.js"
import { requestId } from "../../src/middleware/requestId.js"
import { requireFlag } from "../../src/middleware/requireFlag.js"
import { requireRole } from "../../src/middleware/requireRole.js"
import { validate } from "../../src/middleware/validate.js"
import { HttpError } from "../../src/utils/HttpError.js"

const initialFlags = { ...flags }

afterEach(() => {
  Object.assign(flags, initialFlags)
})

function requestWithHeader(value) {
  return { get: (name) => (name.toLowerCase() === "x-request-id" ? value : undefined) }
}

describe("requestId", () => {
  it("принимает валидный X-Request-Id и возвращает его в ответе", () => {
    const req = requestWithHeader("client-req-0001")
    const res = { set: vi.fn() }
    const next = vi.fn()
    requestId(req, res, next)
    expect(req.id).toBe("client-req-0001")
    expect(res.set).toHaveBeenCalledWith("X-Request-Id", "client-req-0001")
    expect(next).toHaveBeenCalledOnce()
  })

  it("генерирует UUID, если заголовка нет или он невалиден", () => {
    for (const value of [undefined, "short", "bad id with spaces", "x".repeat(200)]) {
      const req = requestWithHeader(value)
      requestId(req, { set: vi.fn() }, vi.fn())
      expect(req.id).toMatch(/^[0-9a-f-]{36}$/)
    }
  })
})

describe("validate", () => {
  const schemas = {
    params: z.object({ id: z.coerce.number().int() }),
    query: z.object({ page: z.coerce.number().default(1) }),
    body: z.object({ name: z.string() }).strict()
  }

  it("кладёт разобранные данные в req.valid", () => {
    const req = { params: { id: "7" }, query: {}, body: { name: "PRism" } }
    const next = vi.fn()
    validate(schemas)(req, {}, next)
    expect(req.valid).toEqual({ params: { id: 7 }, query: { page: 1 }, body: { name: "PRism" } })
    expect(next).toHaveBeenCalledOnce()
  })

  it("бросает ZodError на лишнее поле или пустое тело", () => {
    const extra = { params: { id: "1" }, query: {}, body: { name: "x", role: "ADMIN" } }
    expect(() => validate(schemas)(extra, {}, vi.fn())).toThrow(z.ZodError)
    const empty = { params: { id: "1" }, query: {} }
    expect(() => validate({ body: schemas.body })(empty, {}, vi.fn())).toThrow(z.ZodError)
  })

  it("проверяет только переданные части запроса", () => {
    const req = { params: {}, query: { page: "3" } }
    validate({ query: schemas.query })(req, {}, vi.fn())
    expect(req.valid).toEqual({ query: { page: 3 } })
  })
})

describe("requireFlag", () => {
  it("пропускает запрос при включённом флаге", () => {
    flags.metrics = true
    const next = vi.fn()
    requireFlag("METRICS_ENABLED")({}, {}, next)
    expect(next).toHaveBeenCalledWith()
  })

  it("отвечает 404 FEATURE_DISABLED при выключенном флаге", () => {
    flags.githubApp = false
    const next = vi.fn()
    requireFlag("GITHUB_APP")({}, {}, next)
    const error = next.mock.calls[0][0]
    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({ status: 404, code: "FEATURE_DISABLED" })
  })

  it("понимает и внутреннее имя флага, а на неизвестное падает сразу", () => {
    flags.demoMode = true
    const next = vi.fn()
    requireFlag("demoMode")({}, {}, next)
    expect(next).toHaveBeenCalledWith()
    expect(() => requireFlag("NO_SUCH_FLAG")).toThrow("Неизвестный флаг")
  })
})

describe("notFound", () => {
  it("передаёт 404 NOT_FOUND с методом и путём", () => {
    const next = vi.fn()
    notFound({ method: "GET", path: "/api/nope" }, {}, next)
    expect(next.mock.calls[0][0]).toMatchObject({
      status: 404,
      code: "NOT_FOUND",
      message: "Маршрут GET /api/nope не найден"
    })
  })
})

describe("requireRole", () => {
  it("пропускает нужную роль, остальным — 403, без пользователя — 401", () => {
    const adminOnly = requireRole("ADMIN")
    const allowed = vi.fn()
    adminOnly({ user: { id: 1, role: "ADMIN" } }, {}, allowed)
    expect(allowed).toHaveBeenCalledWith(undefined)
    const denied = vi.fn()
    adminOnly({ user: { id: 2, role: "USER" } }, {}, denied)
    expect(denied.mock.calls[0][0]).toMatchObject({ status: 403, code: "FORBIDDEN" })
    const anonymous = vi.fn()
    adminOnly({}, {}, anonymous)
    expect(anonymous.mock.calls[0][0]).toMatchObject({ status: 401, code: "UNAUTHORIZED" })
  })

  it("падает при создании с неизвестной ролью", () => {
    expect(() => requireRole("ROOT")).toThrow("Неизвестная роль")
  })
})
