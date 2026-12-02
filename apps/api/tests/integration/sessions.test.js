import request from "supertest"
import { afterEach, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import { api } from "../helpers/api.js"
import { authHeader } from "../helpers/auth.js"
import { createUser, DEFAULT_PASSWORD } from "../helpers/factories.js"

const ORIGIN = "http://localhost:5173"

function refreshCookieHeader(res) {
  return (res.headers["set-cookie"] ?? []).find((value) => value.startsWith("prism_rt="))
}

function cookieValue(res) {
  const header = refreshCookieHeader(res)
  return header ? header.split(";")[0].slice("prism_rt=".length) : undefined
}

function cookie(token) {
  return `prism_rt=${token}`
}

async function login(user, userAgent = "Mozilla/5.0 Firefox") {
  const res = await api()
    .post("/api/auth/login")
    .set("User-Agent", userAgent)
    .send({ email: user.email, password: user.password ?? DEFAULT_PASSWORD })
    .expect(200)
  return { res, token: cookieValue(res), auth: authHeader(res.body.accessToken) }
}

function refresh(token, origin = ORIGIN) {
  const req = api().post("/api/auth/refresh")
  if (origin) {
    req.set("Origin", origin)
  }
  return token ? req.set("Cookie", cookie(token)) : req
}

afterEach(() => {
  flags.authRefresh = true
  flags.demoMode = false
})

describe("вход ставит refresh-cookie", () => {
  it("httpOnly, SameSite=Strict, Path=/api/auth, срок 30 дней, без Secure вне production", async () => {
    const user = await createUser()
    const { res, token } = await login(user)
    const header = refreshCookieHeader(res)
    expect(token).toMatch(/^[\w-]{43}$/)
    expect(header).toMatch(/HttpOnly/)
    expect(header).toMatch(/SameSite=Strict/)
    expect(header).toMatch(/Path=\/api\/auth/)
    expect(header).not.toMatch(/Secure/)
    const expires = Date.parse(/Expires=([^;]+)/.exec(header)[1])
    expect(Math.round((expires - Date.now()) / 86400000)).toBe(30)
    expect(res.body.expiresIn).toBe(900)
    expect(res.body).not.toHaveProperty("refreshToken")
    const stored = await prisma.refreshToken.findFirst({ where: { userId: user.id } })
    expect(stored.tokenHash).not.toBe(token)
    expect(stored.userAgent).toBe("Mozilla/5.0 Firefox")
  })

  it("демо-вход тоже начинает сессию", async () => {
    flags.demoMode = true
    await createUser({ email: "maintainer@prism.local" })
    const res = await api().post("/api/auth/demo-login").expect(200)
    expect(cookieValue(res)).toBeTruthy()
  })
})

describe("POST /api/auth/refresh", () => {
  it("ротирует cookie и выдаёт рабочий access", async () => {
    const user = await createUser()
    const { token } = await login(user)
    const res = await refresh(token).expect(200)
    const next = cookieValue(res)
    expect(next).toBeTruthy()
    expect(next).not.toBe(token)
    expect(res.body).toMatchObject({ tokenType: "Bearer", expiresIn: 900 })
    expect(res.body.user).toMatchObject({ id: user.id, email: user.email })
    await api().get("/api/auth/me").set(authHeader(res.body.accessToken)).expect(200)
    const again = await refresh(next).expect(200)
    expect(cookieValue(again)).not.toBe(next)
  })

  it("повтор старой cookie → 401 TOKEN_REUSE, cookie очищена, вся семья отозвана", async () => {
    const user = await createUser()
    const { token } = await login(user)
    const rotated = await refresh(token).expect(200)
    const fresh = cookieValue(rotated)
    await prisma.refreshToken.updateMany({
      where: { usedAt: { not: null } },
      data: { usedAt: new Date(Date.now() - 60000) }
    })
    const res = await refresh(token).expect(401)
    expect(res.body.error.code).toBe("TOKEN_REUSE")
    expect(refreshCookieHeader(res)).toMatch(/prism_rt=;/)
    const stolen = await refresh(fresh).expect(401)
    expect(stolen.body.error.code).toBe("TOKEN_REUSE")
    expect(await prisma.auditLog.count({ where: { action: "auth.token_reuse" } })).toBe(2)
  })

  it("вторая вкладка в окне 10 секунд: 401 TOKEN_INVALID без очистки cookie, сессия жива", async () => {
    const user = await createUser()
    const { token } = await login(user)
    const first = await refresh(token).expect(200)
    const second = await refresh(token).expect(401)
    expect(second.body.error.code).toBe("TOKEN_INVALID")
    expect(refreshCookieHeader(second)).toBeUndefined()
    await refresh(cookieValue(first)).expect(200)
  })

  it("без cookie или с неизвестной → 401 TOKEN_INVALID и очистка cookie", async () => {
    const missing = await refresh(null).expect(401)
    expect(missing.body.error.code).toBe("TOKEN_INVALID")
    const unknown = await refresh("forged").expect(401)
    expect(unknown.body.error.code).toBe("TOKEN_INVALID")
    expect(refreshCookieHeader(unknown)).toMatch(/prism_rt=;/)
  })

  it("истёкшая cookie → 401 TOKEN_INVALID", async () => {
    const user = await createUser()
    const { token } = await login(user)
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    const res = await refresh(token).expect(401)
    expect(res.body.error.code).toBe("TOKEN_INVALID")
  })

  it("без Origin и с чужим Origin → 403 BAD_ORIGIN; Referer сайта подходит", async () => {
    const user = await createUser()
    const { token } = await login(user)
    const missing = await refresh(token, null).expect(403)
    expect(missing.body.error.code).toBe("BAD_ORIGIN")
    await refresh(token, "https://evil.example").expect(403)
    await refresh(token, "null").expect(403)
    await api()
      .post("/api/auth/refresh")
      .set("Referer", `${ORIGIN}/settings/sessions`)
      .set("Cookie", cookie(token))
      .expect(200)
  })

  it("удалённый пользователь → 401 TOKEN_INVALID", async () => {
    const user = await createUser()
    const { token } = await login(user)
    await prisma.user.delete({ where: { id: user.id } })
    await refresh(token).expect(401)
  })
})

describe("выход и сессии", () => {
  it("logout отзывает текущую сессию и очищает cookie, остальные живы", async () => {
    const user = await createUser()
    const phone = await login(user, "Phone")
    const laptop = await login(user, "Laptop")
    const res = await api()
      .post("/api/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", cookie(laptop.token))
      .expect(204)
    expect(refreshCookieHeader(res)).toMatch(/prism_rt=;/)
    const after = await refresh(laptop.token).expect(401)
    expect(after.body.error.code).toBe("TOKEN_REUSE")
    await refresh(phone.token).expect(200)
  })

  it("logout без cookie → 204, без Origin → 403", async () => {
    await api().post("/api/auth/logout").set("Origin", ORIGIN).expect(204)
    const res = await api().post("/api/auth/logout").expect(403)
    expect(res.body.error.code).toBe("BAD_ORIGIN")
  })

  it("logout-all отзывает все сессии, очищает cookie, пишет аудит", async () => {
    const user = await createUser()
    const first = await login(user)
    const second = await login(user)
    const res = await api().post("/api/auth/logout-all").set(first.auth).expect(204)
    expect(refreshCookieHeader(res)).toMatch(/prism_rt=;/)
    await refresh(first.token).expect(401)
    await refresh(second.token).expect(401)
    const entry = await prisma.auditLog.findFirst({ where: { action: "auth.logout_all" } })
    expect(entry).toMatchObject({ actorId: user.id, entity: "User" })
    expect(entry.after).toEqual({ revokedSessions: 2 })
    await api().post("/api/auth/logout-all").expect(401)
  })

  it("GET /auth/sessions: свои устройства, текущее отмечено, IP замаскирован", async () => {
    const user = await createUser()
    const phone = await login(user, "Phone")
    const laptop = await login(user, "Laptop")
    const other = await createUser()
    await login(other, "Other")
    const res = await api()
      .get("/api/auth/sessions")
      .set(laptop.auth)
      .set("Cookie", cookie(laptop.token))
      .expect(200)
    expect(res.body).toHaveLength(2)
    const current = res.body.find((session) => session.current)
    expect(current.userAgent).toBe("Laptop")
    expect(current.ip).toMatch(/\.x$|:x$/)
    expect(res.body.find((session) => !session.current).userAgent).toBe("Phone")
    const noCookie = await api().get("/api/auth/sessions").set(phone.auth).expect(200)
    expect(noCookie.body.every((session) => !session.current)).toBe(true)
    await api().get("/api/auth/sessions").expect(401)
  })

  it("DELETE /auth/sessions/:familyId: своя 204, чужая 403, нет 404", async () => {
    const user = await createUser()
    const phone = await login(user, "Phone")
    const laptop = await login(user, "Laptop")
    const intruder = await createUser()
    const intruderLogin = await login(intruder)
    const list = await api().get("/api/auth/sessions").set(laptop.auth).expect(200)
    const phoneFamily = list.body.find((session) => session.userAgent === "Phone").familyId

    const foreign = await api()
      .delete(`/api/auth/sessions/${phoneFamily}`)
      .set(intruderLogin.auth)
      .expect(403)
    expect(foreign.body.error.code).toBe("FORBIDDEN")
    await api().delete("/api/auth/sessions/no-such-family").set(laptop.auth).expect(404)
    await api().delete(`/api/auth/sessions/${phoneFamily}`).expect(401)

    await api().delete(`/api/auth/sessions/${phoneFamily}`).set(laptop.auth).expect(204)
    await refresh(phone.token).expect(401)
    await refresh(laptop.token).expect(200)
  })

  it("завершение текущей сессии через DELETE очищает cookie", async () => {
    const user = await createUser()
    const { token, auth } = await login(user)
    const [session] = (await api().get("/api/auth/sessions").set(auth).expect(200)).body
    const res = await api()
      .delete(`/api/auth/sessions/${session.familyId}`)
      .set(auth)
      .set("Cookie", cookie(token))
      .expect(204)
    expect(refreshCookieHeader(res)).toMatch(/prism_rt=;/)
  })
})

describe("смена пароля", () => {
  it("отзывает все сессии, кроме текущей, и пишет аудит", async () => {
    const user = await createUser()
    const phone = await login(user, "Phone")
    const laptop = await login(user, "Laptop")
    await api()
      .patch("/api/auth/password")
      .set(laptop.auth)
      .set("Cookie", cookie(laptop.token))
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "NewPassword456" })
      .expect(204)
    await refresh(phone.token).expect(401)
    await refresh(laptop.token).expect(200)
    const entry = await prisma.auditLog.findFirst({ where: { action: "auth.password_change" } })
    expect(entry.after).toEqual({ revokedSessions: 1, keptCurrent: true })
    await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: "NewPassword456" })
      .expect(200)
  })

  it("без cookie отзываются все сессии", async () => {
    const user = await createUser()
    const first = await login(user)
    await api()
      .patch("/api/auth/password")
      .set(first.auth)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "NewPassword456" })
      .expect(204)
    await refresh(first.token).expect(401)
  })

  it("неверный текущий пароль → 400, сессии не трогаются", async () => {
    const user = await createUser()
    const first = await login(user)
    const res = await api()
      .patch("/api/auth/password")
      .set(first.auth)
      .send({ currentPassword: "WrongPassword1", newPassword: "NewPassword456" })
      .expect(400)
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS")
    await refresh(first.token).expect(200)
  })
})

describe("AUTH_REFRESH=false", () => {
  it("вход без cookie, access на 1 час, эндпоинты сессий → 404 FEATURE_DISABLED", async () => {
    flags.authRefresh = false
    const user = await createUser()
    const { res, auth } = await login(user)
    expect(refreshCookieHeader(res)).toBeUndefined()
    expect(res.body.expiresIn).toBe(3600)
    expect(await prisma.refreshToken.count()).toBe(0)
    const calls = [
      api().post("/api/auth/refresh").set("Origin", ORIGIN),
      api().post("/api/auth/logout").set("Origin", ORIGIN),
      api().post("/api/auth/logout-all").set(auth),
      api().get("/api/auth/sessions").set(auth),
      api().delete("/api/auth/sessions/any").set(auth)
    ]
    for (const call of calls) {
      const response = await call.expect(404)
      expect(response.body.error.code).toBe("FEATURE_DISABLED")
    }
    await api()
      .patch("/api/auth/password")
      .set(auth)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "NewPassword456" })
      .expect(204)
  })
})
