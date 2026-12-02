import { verifyAccessToken } from "../services/auth.service.js"
import { unauthorized } from "../utils/HttpError.js"

const BEARER = /^Bearer ([A-Za-z0-9._-]+)$/

export function requireAuth(req, _res, next) {
  const match = BEARER.exec(req.get("authorization") ?? "")
  if (!match) {
    next(unauthorized())
    return
  }
  req.user = verifyAccessToken(match[1])
  next()
}
