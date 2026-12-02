import { env } from "../config/env.js"
import { forbidden } from "../utils/HttpError.js"

function originOf(value) {
  try {
    return new URL(value).origin
  } catch {
    return null
  }
}

export function requestOrigin(req) {
  const origin = req.get("origin")
  if (origin && origin !== "null") {
    return originOf(origin)
  }
  const referer = req.get("referer")
  return referer ? originOf(referer) : null
}

export function originCheck(req, _res, next) {
  const origin = requestOrigin(req)
  const allowed = env.CORS_ORIGIN.map(originOf)
  if (origin && allowed.includes(origin)) {
    next()
    return
  }
  next(forbidden("BAD_ORIGIN", "Запрос пришёл не с сайта PRism"))
}
