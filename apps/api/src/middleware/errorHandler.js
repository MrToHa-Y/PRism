import { z } from "@prism/shared"
import { logger } from "../config/logger.js"
import { HttpError } from "../utils/HttpError.js"

const DB_DOWN_CODES = new Set(["P1001", "P1002", "P1017"])

const INTERNAL = {
  status: 500,
  code: "INTERNAL_ERROR",
  message: "Внутренняя ошибка сервера. Она уже записана в журнал"
}

function zodDetails(error) {
  return error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))
}

function prismaTargets(meta) {
  const target = meta?.target
  if (Array.isArray(target)) {
    return target
  }
  return typeof target === "string" ? [target] : []
}

function fromPrisma(error) {
  const code = error.code ?? error.errorCode
  if (error.name === "PrismaClientInitializationError" || DB_DOWN_CODES.has(code)) {
    return {
      status: 503,
      code: "DB_UNAVAILABLE",
      message: "База данных недоступна, попробуйте позже"
    }
  }
  if (code === "P2002") {
    return {
      status: 409,
      code: "CONFLICT",
      message: "Такая запись уже существует",
      details: prismaTargets(error.meta).map((path) => ({ path, message: "Значение уже занято" }))
    }
  }
  if (code === "P2003") {
    return { status: 409, code: "CONFLICT_RELATION", message: "Запись связана с другими данными" }
  }
  if (code === "P2025") {
    return { status: 404, code: "NOT_FOUND", message: "Не найдено" }
  }
  return INTERNAL
}

export function toErrorShape(error) {
  if (error instanceof HttpError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details
    }
  }
  if (error instanceof z.ZodError) {
    return {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Некорректные данные",
      details: zodDetails(error)
    }
  }
  if (error?.type === "entity.parse.failed") {
    return {
      status: 400,
      code: "INVALID_JSON",
      message: "Тело запроса не является корректным JSON"
    }
  }
  if (error?.type === "entity.too.large") {
    return { status: 400, code: "VALIDATION_ERROR", message: "Тело запроса слишком большое" }
  }
  if (error?.name === "TokenExpiredError") {
    return { status: 401, code: "TOKEN_EXPIRED", message: "Срок действия токена истёк" }
  }
  if (error?.name === "JsonWebTokenError") {
    return { status: 401, code: "UNAUTHORIZED", message: "Требуется авторизация" }
  }
  if (typeof error?.name === "string" && error.name.startsWith("PrismaClient")) {
    return fromPrisma(error)
  }
  return INTERNAL
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error)
    return
  }
  const shape = toErrorShape(error)
  if (shape.status >= 500) {
    const log = req.log ?? logger
    log.error({ err: error, requestId: req.id }, `Ошибка ${shape.code}`)
  }
  const body = { code: shape.code, message: shape.message }
  if (shape.details !== undefined) {
    body.details = shape.details
  }
  body.requestId = req.id
  res.status(shape.status).json({ error: body })
}
