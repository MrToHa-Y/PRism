import jwt from "jsonwebtoken"
import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { ACCESS_AUDIENCE } from "../../src/services/auth.service.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createUser } from "../helpers/factories.js"

const SECRET = process.env.JWT_SECRET

const newUser = {
  email: "  New.User@Example.COM ",
  name: "Новый Мейнтейнер",
  password: "Secret123"
}

describe("POST /api/auth/register", () => {
  it("201: создаёт пользователя с ролью USER и нормализованным email", async () => {
    const res = await api().post("/api/auth/register").send(newUser)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      id: expect.any(Number),
      email: "new.user@example.com",
      name: "Новый Мейнтейнер",
      role: "USER",
      githubLogin: null,
      lastLoginAt: null
    })
    expect(res.body).not.toHaveProperty("accessToken")
    const stored = await prisma.user.findUnique({ where: { email: "new.user@example.com" } })
    expect(stored.role).toBe("USER")
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$04\$/)
  })

  it("400: поле role в теле не принимается, пользователь не создаётся", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ ...newUser, role: "ADMIN" })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe("VALIDATION_ERROR")
    expect(await prisma.user.count()).toBe(0)
  })

  it("400: слабый пароль и короткое имя — ошибки по полям", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ email: "bad", name: "A", password: "short" })
    expect(res.status).toBe(400)
    const paths = res.body.error.details.map((detail) => detail.path)
    expect(paths).toEqual(expect.arrayContaining(["email", "name", "password"]))
  })

  it("409 EMAIL_TAKEN: повторный email без учёта регистра", async () => {
    await api().post("/api/auth/register").send(newUser).expect(201)
    const res = await api()
      .post("/api/auth/register")
      .send({ ...newUser, email: "NEW.USER@example.com" })
    expect(res.status).toBe(409)
    expect(res.body.error).toMatchObject({ code: "EMAIL_TAKEN", requestId: expect.any(String) })
  })

  it("429 после 5 регистраций в час с одного IP", async () => {
    for (let index = 0; index < 5; index += 1) {
      await api()
        .post("/api/auth/register")
        .send({ ...newUser, email: `burst${index}@example.com` })
        .expect(201)
    }
    const res = await api()
      .post("/api/auth/register")
      .send({ ...newUser, email: "burst6@example.com" })
    expect(res.status).toBe(429)
    expect(res.body.error.code).toBe("RATE_LIMITED")
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0)
  })
})

describe("POST /api/auth/login", () => {
  it("200: выдаёт access-токен и обновляет lastLoginAt", async () => {
    const user = await createUser()
    const res = await api()
      .post("/api/auth/login")
      .send({ email: user.email.toUpperCase(), password: user.password })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      accessToken: expect.any(String),
      tokenType: "Bearer",
      expiresIn: 900,
      user: { id: user.id, email: user.email, role: "USER", lastLoginAt: expect.any(String) }
    })
    const payload = jwt.verify(res.body.accessToken, SECRET, { audience: ACCESS_AUDIENCE })
    expect(payload).toMatchObject({ sub: String(user.id), role: "USER" })
    expect(payload.exp - payload.iat).toBe(900)
  })

  it("401: неверный пароль и несуществующий email дают одинаковый ответ", async () => {
    const user = await createUser()
    const wrongPassword = await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: "Wrong12345" })
    const unknownEmail = await api()
      .post("/api/auth/login")
      .send({ email: "nobody@test.local", password: "Wrong12345" })
    expect(wrongPassword.status).toBe(401)
    expect(unknownEmail.status).toBe(401)
    const strip = ({ error: { requestId: _requestId, ...rest } }) => rest
    expect(strip(wrongPassword.body)).toEqual(strip(unknownEmail.body))
    expect(strip(wrongPassword.body)).toEqual({
      code: "INVALID_CREDENTIALS",
      message: "Неверный email или пароль"
    })
  })

  it("400: лишнее поле в теле входа", async () => {
    const res = await api()
      .post("/api/auth/login")
      .send({ email: "a@b.cd", password: "x", remember: true })
    expect(res.status).toBe(400)
  })

  it("429 после 10 попыток для пары IP + email", async () => {
    const user = await createUser()
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await api()
        .post("/api/auth/login")
        .send({ email: user.email, password: "Wrong12345" })
        .expect(401)
    }
    const blocked = await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: user.password })
    expect(blocked.status).toBe(429)
    expect(blocked.body.error.code).toBe("RATE_LIMITED")
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0)
    const otherEmail = await api()
      .post("/api/auth/login")
      .send({ email: "other@test.local", password: "Wrong12345" })
    expect(otherEmail.status).toBe(401)
  })
})

describe("GET /api/auth/me", () => {
  it("200: возвращает пользователя из токена", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    const res = await api().get("/api/auth/me").set(authHeader(accessToken))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: user.id, email: user.email, role: "USER" })
  })

  it("401 UNAUTHORIZED без токена и с мусорным токеном", async () => {
    const missing = await api().get("/api/auth/me")
    expect(missing.status).toBe(401)
    expect(missing.body.error.code).toBe("UNAUTHORIZED")
    const garbage = await api().get("/api/auth/me").set(authHeader("not.a.jwt"))
    expect(garbage.status).toBe(401)
    const basic = await api().get("/api/auth/me").set("Authorization", "Basic abc")
    expect(basic.status).toBe(401)
  })

  it("401 TOKEN_EXPIRED для истёкшего токена", async () => {
    const user = await createUser()
    const expired = jwt.sign({ role: "USER" }, SECRET, {
      subject: String(user.id),
      audience: ACCESS_AUDIENCE,
      expiresIn: -10
    })
    const res = await api().get("/api/auth/me").set(authHeader(expired))
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe("TOKEN_EXPIRED")
  })

  it("401 для токена с чужим секретом, другой аудиторией, alg none или неизвестной ролью", async () => {
    const user = await createUser()
    const subject = String(user.id)
    const tokens = [
      jwt.sign({ role: "USER" }, "another-secret-another-secret-123456", {
        subject,
        audience: ACCESS_AUDIENCE
      }),
      jwt.sign({ role: "USER" }, SECRET, { subject, audience: "prism:github-state" }),
      jwt.sign({ role: "ADMIN" }, null, { subject, audience: ACCESS_AUDIENCE, algorithm: "none" }),
      jwt.sign({ role: "ROOT" }, SECRET, { subject, audience: ACCESS_AUDIENCE }),
      jwt.sign({ role: "USER" }, SECRET, { subject: "abc", audience: ACCESS_AUDIENCE })
    ]
    for (const token of tokens) {
      const res = await api().get("/api/auth/me").set(authHeader(token))
      expect(res.status).toBe(401)
      expect(res.body.error.code).toBe("UNAUTHORIZED")
    }
  })

  it("401, если пользователь из токена удалён", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    await prisma.user.delete({ where: { id: user.id } })
    const res = await api().get("/api/auth/me").set(authHeader(accessToken))
    expect(res.status).toBe(401)
  })
})

describe("PATCH /api/auth/password", () => {
  it("204: после смены входит только новый пароль", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    await api()
      .patch("/api/auth/password")
      .set(authHeader(accessToken))
      .send({ currentPassword: user.password, newPassword: "BrandNew456" })
      .expect(204)
    await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: user.password })
      .expect(401)
    await api()
      .post("/api/auth/login")
      .send({ email: user.email, password: "BrandNew456" })
      .expect(200)
  })

  it("400 INVALID_CREDENTIALS при неверном текущем пароле", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    const res = await api()
      .patch("/api/auth/password")
      .set(authHeader(accessToken))
      .send({ currentPassword: "Wrong12345", newPassword: "BrandNew456" })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS")
  })

  it("400, если новый пароль совпадает с текущим или слабый", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    const same = await api()
      .patch("/api/auth/password")
      .set(authHeader(accessToken))
      .send({ currentPassword: user.password, newPassword: user.password })
    expect(same.status).toBe(400)
    expect(same.body.error.details[0].path).toBe("newPassword")
    const weak = await api()
      .patch("/api/auth/password")
      .set(authHeader(accessToken))
      .send({ currentPassword: user.password, newPassword: "12345678" })
    expect(weak.status).toBe(400)
  })

  it("401 без токена", async () => {
    await api()
      .patch("/api/auth/password")
      .send({ currentPassword: "a", newPassword: "BrandNew456" })
      .expect(401)
  })
})
