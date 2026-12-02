import { notFound as notFoundError } from "../utils/HttpError.js"

export function notFound(req, _res, next) {
  next(notFoundError("NOT_FOUND", `Маршрут ${req.method} ${req.path} не найден`))
}
