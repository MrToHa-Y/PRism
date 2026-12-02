import request from "supertest"
import app from "../../src/app.js"

const SECRET_KEYS = new Set(["passwordHash", "tokenHash"])
const METHODS = ["get", "post", "put", "patch", "delete"]

export const checkedResponses = { count: 0 }

export function findSecretKeys(value, path = "body") {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findSecretKeys(item, `${path}[${index}]`))
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, nested]) => [
      ...(SECRET_KEYS.has(key) ? [`${path}.${key}`] : []),
      ...findSecretKeys(nested, `${path}.${key}`)
    ])
  }
  return []
}

export function assertNoSecrets(res) {
  checkedResponses.count += 1
  const found = findSecretKeys(res.body)
  if (found.length > 0) {
    throw new Error(
      `Ответ ${res.req.method} ${res.req.path} содержит секретные поля: ${found.join(", ")}`
    )
  }
}

export function api() {
  const agent = request(app)
  return Object.fromEntries(
    METHODS.map((method) => [method, (url) => agent[method](url).expect(assertNoSecrets)])
  )
}
