import { describe, expect, it, vi } from "vitest"
import {
  ApiError,
  apiFetch,
  getAccessToken,
  onAuthFailure,
  refreshSession,
  setAccessToken
} from "@/api/client.js"

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers }
  })
}

const expired = () =>
  json(401, { error: { code: "TOKEN_EXPIRED", message: "Токен истёк", requestId: "req-1" } })
const session = (token) =>
  json(200, {
    accessToken: token,
    tokenType: "Bearer",
    expiresIn: 900,
    user: { id: 1, role: "USER" }
  })

function mockFetch(handler) {
  const fetchMock = vi.fn(async (url, init) => handler(String(url), init))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

describe("apiFetch", () => {
  it("sends credentials and the bearer token", async () => {
    setAccessToken("token-1")
    const fetchMock = mockFetch(() => json(200, { ok: true }))
    await apiFetch("/auth/me")
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/auth/me")
    expect(init.credentials).toBe("include")
    expect(init.headers.Authorization).toBe("Bearer token-1")
  })

  it("builds the query string without empty values", async () => {
    const fetchMock = mockFetch(() => json(200, { data: [] }))
    await apiFetch("/analyses", {
      query: { verdict: ["SLOP", "REVIEW"], page: 2, author: "", q: undefined }
    })
    expect(fetchMock.mock.calls[0][0]).toBe("/api/analyses?verdict=SLOP%2CREVIEW&page=2")
  })

  it("turns an error body into ApiError", async () => {
    mockFetch(() =>
      json(409, {
        error: {
          code: "EMAIL_TAKEN",
          message: "Этот email уже зарегистрирован",
          details: [],
          requestId: "abc"
        }
      })
    )
    const error = await apiFetch("/auth/register", { method: "POST", body: {}, auth: false }).catch(
      (caught) => caught
    )
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: "EMAIL_TAKEN", requestId: "abc" })
  })

  it("reads Retry-After on 429", async () => {
    mockFetch(() =>
      json(
        429,
        { error: { code: "RATE_LIMITED", message: "Слишком много" } },
        { "retry-after": "42" }
      )
    )
    const error = await apiFetch("/auth/login", { method: "POST", body: {}, auth: false }).catch(
      (caught) => caught
    )
    expect(error.retryAfter).toBe(42)
  })

  it("refreshes once for parallel 401 TOKEN_EXPIRED and retries every request", async () => {
    setAccessToken("old")
    let refreshCalls = 0
    const fetchMock = mockFetch(async (url, init) => {
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1
        await new Promise((resolve) => setTimeout(resolve, 10))
        return session("new")
      }
      if (init.headers.Authorization === "Bearer old") {
        return expired()
      }
      return json(200, { url })
    })

    const results = await Promise.all([
      apiFetch("/analyses"),
      apiFetch("/repositories"),
      apiFetch("/stats/overview")
    ])

    expect(refreshCalls).toBe(1)
    expect(results.map((result) => result.url)).toEqual([
      "/api/analyses",
      "/api/repositories",
      "/api/stats/overview"
    ])
    expect(getAccessToken()).toBe("new")
    const retried = fetchMock.mock.calls.filter(
      ([, init]) => init.headers.Authorization === "Bearer new"
    )
    expect(retried).toHaveLength(3)
  })

  it("retries refresh once when another tab rotated the cookie a moment ago", async () => {
    setAccessToken(null)
    let refreshCalls = 0
    mockFetch(async () => {
      refreshCalls += 1
      return refreshCalls === 1 ? json(401, { error: { code: "TOKEN_INVALID" } }) : session("tab2")
    })

    const result = await refreshSession()

    expect(refreshCalls).toBe(2)
    expect(result.accessToken).toBe("tab2")
    expect(getAccessToken()).toBe("tab2")
  })

  it("does not retry refresh after TOKEN_REUSE", async () => {
    setAccessToken(null)
    const fetchMock = mockFetch(async () => json(401, { error: { code: "TOKEN_REUSE" } }))

    expect(await refreshSession()).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("throws instead of ending the session when the server is restarting", async () => {
    setAccessToken(null)
    mockFetch(async () => new Response("", { status: 502 }))

    const error = await refreshSession().catch((caught) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
  })

  it("throws NETWORK_ERROR from refresh when the server is unreachable", async () => {
    setAccessToken(null)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch")
      })
    )

    const error = await refreshSession().catch((caught) => caught)

    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" })
  })

  it("keeps the session when refresh hits a server outage during a request", async () => {
    setAccessToken("old")
    const listener = vi.fn()
    const off = onAuthFailure(listener)
    mockFetch((url) =>
      url.endsWith("/auth/refresh") ? new Response("", { status: 503 }) : expired()
    )

    const error = await apiFetch("/analyses").catch((caught) => caught)

    expect(error.status).toBe(503)
    expect(listener).not.toHaveBeenCalled()
    off()
  })

  it("calls onAuthFailure when refresh fails", async () => {
    setAccessToken("old")
    const listener = vi.fn()
    const off = onAuthFailure(listener)
    mockFetch((url) =>
      url.endsWith("/auth/refresh") ? json(401, { error: { code: "TOKEN_INVALID" } }) : expired()
    )

    const error = await apiFetch("/analyses").catch((caught) => caught)

    expect(error.code).toBe("TOKEN_EXPIRED")
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getAccessToken()).toBeNull()
    off()
  })

  it("maps a network failure to NETWORK_ERROR", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch")
      })
    )
    const error = await apiFetch("/config", { auth: false }).catch((caught) => caught)
    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" })
  })
})
