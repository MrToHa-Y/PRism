import { ROLES } from "@prism/shared"
import { forbidden, unauthorized } from "../utils/HttpError.js"

export function requireRole(...roles) {
  for (const role of roles) {
    if (!ROLES.includes(role)) {
      throw new Error(`Неизвестная роль: ${role}`)
    }
  }
  return (req, _res, next) => {
    if (!req.user) {
      next(unauthorized())
      return
    }
    next(roles.includes(req.user.role) ? undefined : forbidden())
  }
}
