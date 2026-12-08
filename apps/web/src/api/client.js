const BASE_URL = (import.meta.env?.VITE_API_URL ?? "/api").replace(/\/$/, "")

let accessToken = null
let refreshPromise = null
const authFailureListeners = new Set()
const sessionListeners = new Set()

export class ApiError extends Error {
  constructor({ status, code, message, details = [], requestId = null, retryAfter = null }) {
    super(message || code || "Ошибка запроса")
    this.name = "ApiError"
    this.status = status
    this.code = code ?? "INTERNAL_ERROR"
    this.details = details
    this.requestId = requestId
    this.retryAfter = retryAfter
  }
}

export function setAccessToken(token) {
  accessToken = token || null
}

export function getAccessToken() {
  return accessToken
}

export function onAuthFailure(listener) {
  authFailureListeners.add(listener)
  return () => authFailureListeners.delete(listener)
}

export function onSessionRefreshed(listener) {
  sessionListeners.add(listener)
  return () => sessionListeners.delete(listener)
}

function notifyAuthFailure(error) {
  accessToken = null
  authFailureListeners.forEach((listener) => listener(error))
}

export function apiUrl(path, query) {
  const url = `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`
  if (!query) {
    return url
  }
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") {
      continue
    }
    params.set(key, Array.isArray(value) ? value.join(",") : String(value))
  }
  const search = params.toString()
  return search ? `${url}?${search}` : url
}

async function send(path, { method = "GET", body, query, signal, auth = true, headers = {} }) {
  const init = {
    method,
    credentials: "include",
    signal,
    headers: { Accept: "application/json", ...headers }
  }
  if (body !== undefined) {
    init.headers["Content-Type"] = "application/json"
    init.body = JSON.stringify(body)
  }
  if (auth && accessToken) {
    init.headers.Authorization = `Bearer ${accessToken}`
  }
  try {
    return await fetch(apiUrl(path, query), init)
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error
    }
    throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: "Нет соединения с сервером" })
  }
}

async function readBody(response) {
  if (response.status === 204) {
    return null
  }
  const type = response.headers.get("content-type") ?? ""
  if (type.includes("application/json")) {
    try {
      return await response.json()
    } catch {
      return null
    }
  }
  const text = await response.text()
  return text || null
}

function readRetryAfter(headers) {
  const direct = Number(headers.get("retry-after"))
  if (Number.isFinite(direct) && direct > 0) {
    return direct
  }
  const match = /reset=(\d+)/.exec(headers.get("ratelimit") ?? "")
  return match ? Number(match[1]) : NaN
}

function toApiError(response, body) {
  const payload = body && typeof body === "object" ? (body.error ?? body) : {}
  const retryAfter = readRetryAfter(response.headers)
  return new ApiError({
    status: response.status,
    code: payload.code ?? (response.status >= 500 ? "INTERNAL_ERROR" : `HTTP_${response.status}`),
    message: payload.message,
    details: Array.isArray(payload.details) ? payload.details : [],
    requestId: payload.requestId ?? response.headers.get("x-request-id"),
    retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null
  })
}

export const REFRESH_RACE_DELAY_MS = 300

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function requestRefresh() {
  const response = await send("/auth/refresh", { method: "POST", auth: false })
  const body = await readBody(response)
  return { response, body }
}

export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        let { response, body } = await requestRefresh()
        if (response.status === 401 && body?.error?.code === "TOKEN_INVALID") {
          await wait(REFRESH_RACE_DELAY_MS)
          ;({ response, body } = await requestRefresh())
        }
        if (response.status >= 500 || response.status === 429) {
          throw toApiError(response, body)
        }
        if (!response.ok || !body?.accessToken) {
          accessToken = null
          return null
        }
        accessToken = body.accessToken
        sessionListeners.forEach((listener) => listener(body))
        return body
      } finally {
        refreshPromise = null
      }
    })()
  }
  return refreshPromise
}

export async function apiFetch(path, options = {}) {
  const { retried = false, ...request } = options
  const response = await send(path, request)
  const body = await readBody(response)
  if (response.ok) {
    return body
  }
  const error = toApiError(response, body)
  if (response.status === 401 && request.auth !== false) {
    if (error.code === "TOKEN_EXPIRED" && !retried) {
      const session = await refreshSession()
      if (session) {
        return apiFetch(path, { ...options, retried: true })
      }
      notifyAuthFailure(error)
    } else if (accessToken || retried) {
      notifyAuthFailure(error)
    }
  }
  throw error
}

export const api = {
  get: (path, options) => apiFetch(path, { ...options, method: "GET" }),
  post: (path, body, options) => apiFetch(path, { ...options, method: "POST", body }),
  patch: (path, body, options) => apiFetch(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => apiFetch(path, { ...options, method: "DELETE" })
}
