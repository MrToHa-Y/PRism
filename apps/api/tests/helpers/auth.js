import request from "supertest"

export async function loginAs(app, user) {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password: user.password })
  if (res.status !== 200) {
    throw new Error(`Не удалось войти как ${user.email}: ${res.status} ${JSON.stringify(res.body)}`)
  }
  return { accessToken: res.body.accessToken, cookie: res.headers["set-cookie"] ?? [] }
}

export function authHeader(token) {
  return { Authorization: `Bearer ${token}` }
}
