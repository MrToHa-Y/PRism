import { assertFlagName, isEnabled } from "../config/flags.js"
import { notFound } from "../utils/HttpError.js"

export function requireFlag(name) {
  assertFlagName(name)
  return (_req, _res, next) => {
    if (isEnabled(name)) {
      next()
      return
    }
    next(notFound("FEATURE_DISABLED", "Эта функция выключена в настройках сервера"))
  }
}
