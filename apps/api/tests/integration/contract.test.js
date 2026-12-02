import {
  analysisHistoryItem,
  analysisListItem,
  analysisReport,
  commentResponse,
  overviewResponse,
  paginated,
  precisionResponse,
  repositoryDetail,
  repositoryItem,
  ruleItem,
  trustItem
} from "@prism/shared"
import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { buildOpenApiDocument } from "../../src/docs/openapi.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin } from "../helpers/factories.js"

function expectSchema(schema, value) {
  const result = schema.safeParse(value)
  expect(result.error?.issues ?? []).toEqual([])
}

describe("контракт: ответы совпадают со схемами OpenAPI", () => {
  it("анализы, репозитории, правила, доверие, статистика", async () => {
    const admin = await createAdmin()
    const auth = authHeader((await loginAs(app, admin)).accessToken)
    const created = await api()
      .post("/api/analyses")
      .set(auth)
      .send({ prUrl: "https://github.com/openfield/tinyparse/pull/421" })
      .expect(201)
    expectSchema(analysisReport, created.body)
    const id = created.body.id
    const repositoryId = created.body.repository.id
    const responses = [
      [paginated(analysisListItem), "/api/analyses"],
      [analysisReport, `/api/analyses/${id}`],
      [analysisHistoryItem.array(), `/api/analyses/${id}/history`],
      [commentResponse, `/api/analyses/${id}/comment`],
      [paginated(repositoryItem), "/api/repositories"],
      [repositoryDetail, `/api/repositories/${repositoryId}`],
      [ruleItem.array(), "/api/rules"],
      [overviewResponse, "/api/stats/overview"],
      [precisionResponse, "/api/stats/rules"]
    ]
    for (const [schema, path] of responses) {
      const res = await api().get(path).set(auth).expect(200)
      expectSchema(schema, res.body)
    }
    const trust = await api()
      .post("/api/trust")
      .set(auth)
      .send({ login: "contract", status: "VOUCHED", reason: "Проверка контракта" })
      .expect(201)
    expectSchema(trustItem, trust.body)
    const decided = await api()
      .patch(`/api/analyses/${id}`)
      .set(auth)
      .send({ decision: "FALSE_POSITIVE" })
      .expect(200)
    expectSchema(analysisReport, decided.body)
  })

  it("каждый смонтированный маршрут описан в OpenAPI", () => {
    const documented = new Set(
      Object.entries(buildOpenApiDocument().paths).flatMap(([path, methods]) =>
        Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`)
      )
    )
    const mounted = []
    const walk = (stack) => {
      for (const layer of stack) {
        if (layer.route) {
          const path = layer.route.path.replace(/:(\w+)/g, "{$1}")
          for (const method of Object.keys(layer.route.methods)) {
            mounted.push(`${method.toUpperCase()} /api${path}`)
          }
        } else if (layer.handle?.stack) {
          walk(layer.handle.stack)
        }
      }
    }
    walk(app.router.stack)
    const apiRoutes = mounted.filter((route) => !route.includes("/docs"))
    expect(apiRoutes.length).toBeGreaterThanOrEqual(35)
    expect(apiRoutes.filter((route) => !documented.has(route))).toEqual([])
  })
})
