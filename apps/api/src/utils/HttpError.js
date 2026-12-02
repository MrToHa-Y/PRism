export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.name = "HttpError"
    this.status = status
    this.code = code
    if (details !== undefined) {
      this.details = details
    }
  }
}

function factory(status, defaultCode, defaultMessage) {
  return (code = defaultCode, message = defaultMessage, details) =>
    new HttpError(status, code, message, details)
}

export const badRequest = factory(400, "VALIDATION_ERROR", "Некорректные данные")
export const unauthorized = factory(401, "UNAUTHORIZED", "Требуется авторизация")
export const forbidden = factory(403, "FORBIDDEN", "Недостаточно прав")
export const notFound = factory(404, "NOT_FOUND", "Не найдено")
export const conflict = factory(409, "CONFLICT", "Конфликт с существующими данными")
export const tooMany = factory(429, "RATE_LIMITED", "Слишком много запросов, попробуйте позже")
export const badGateway = factory(502, "GITHUB_UNAVAILABLE", "GitHub недоступен, попробуйте позже")
export const unavailable = factory(503, "DB_UNAVAILABLE", "Сервис временно недоступен")
