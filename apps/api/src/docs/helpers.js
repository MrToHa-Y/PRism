import { errorResponse } from "@prism/shared"

export const ERROR_DESCRIPTIONS = {
  400: "Некорректные данные (VALIDATION_ERROR, INVALID_JSON)",
  401: "Нет токена, токен неверный или истёк (UNAUTHORIZED, TOKEN_EXPIRED)",
  403: "Недостаточно прав (FORBIDDEN)",
  404: "Не найдено (NOT_FOUND)",
  409: "Конфликт с существующими данными",
  429: "Слишком много запросов (RATE_LIMITED), см. заголовок Retry-After"
}

export const bearer = [{ bearerAuth: [] }]

export function json(description, schema) {
  return { description, content: { "application/json": { schema } } }
}

export function errors(descriptions) {
  return Object.fromEntries(
    Object.entries(descriptions).map(([status, description]) => [
      status,
      json(description ?? ERROR_DESCRIPTIONS[status], errorResponse)
    ])
  )
}

export function body(schema) {
  return { body: { content: { "application/json": { schema } } } }
}
