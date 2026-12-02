import { describe, expect, it } from "vitest"
import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi"
import * as shared from "../src/index.js"
import {
  CATEGORY_KEYS,
  DEFAULT_WEIGHTS,
  RULE_CATEGORY,
  RULE_CODES,
  SPECTRUM_ORDER,
  changePasswordBody,
  createAnalysisBody,
  createTrustBody,
  decisionBody,
  emptyCategoryPoints,
  listAnalysesQuery,
  paginationQuery,
  registerBody,
  simulateBody,
  updateRepositoryBody,
  updateRoleBody,
  updateRuleBody
} from "../src/index.js"

const validUser = {
  email: "Maintainer@Prism.local ",
  name: "Демо мейнтейнер",
  password: "Demo12345!"
}

describe("registerBody", () => {
  it("accepts a valid body and normalises the email", () => {
    const result = registerBody.safeParse(validUser)
    expect(result.success).toBe(true)
    expect(result.data.email).toBe("maintainer@prism.local")
  })

  it("rejects the role field (strict)", () => {
    const result = registerBody.safeParse({ ...validUser, role: "ADMIN" })
    expect(result.success).toBe(false)
    expect(result.error.issues[0].code).toBe("unrecognized_keys")
  })

  it.each([
    ["short password", { password: "a1b2" }],
    ["password without digit", { password: "onlyletters" }],
    ["password without letter", { password: "1234567890" }],
    ["too long password", { password: `a1${"x".repeat(80)}` }],
    ["bad email", { email: "nope" }],
    ["short name", { name: "A" }]
  ])("rejects %s", (_, patch) => {
    expect(registerBody.safeParse({ ...validUser, ...patch }).success).toBe(false)
  })
})

describe("changePasswordBody", () => {
  it("requires a different new password", () => {
    expect(
      changePasswordBody.safeParse({ currentPassword: "Demo12345!", newPassword: "Demo12345!" })
        .success
    ).toBe(false)
    expect(
      changePasswordBody.safeParse({ currentPassword: "Demo12345!", newPassword: "New12345!" })
        .success
    ).toBe(true)
  })
})

describe("analysis schemas", () => {
  it("validates the PR link", () => {
    expect(
      createAnalysisBody.safeParse({ prUrl: "https://github.com/openfield/tinyparse/pull/427" })
        .success
    ).toBe(true)
    const bad = createAnalysisBody.safeParse({ prUrl: "https://github.com/openfield/tinyparse" })
    expect(bad.success).toBe(false)
    expect(bad.error.issues[0].message).toContain("github.com/owner/repo/pull/123")
  })

  it("parses list filters from query strings", () => {
    const query = listAnalysesQuery.parse({
      verdict: "slop, review",
      minScore: "30",
      page: "3",
      limit: "10"
    })
    expect(query).toMatchObject({
      verdict: ["SLOP", "REVIEW"],
      minScore: 30,
      page: 3,
      limit: 10,
      sort: "createdAt",
      order: "desc"
    })
    expect(listAnalysesQuery.safeParse({ minScore: "70", maxScore: "20" }).success).toBe(false)
    expect(listAnalysesQuery.safeParse({ verdict: "MAYBE" }).success).toBe(false)
  })

  it("limits decisions to known values", () => {
    expect(
      decisionBody.safeParse({ decision: "CONFIRMED_SLOP", notes: "Подтверждаю" }).success
    ).toBe(true)
    expect(decisionBody.safeParse({ decision: "DELETE" }).success).toBe(false)
  })

  it("applies pagination defaults and bounds", () => {
    expect(paginationQuery.parse({})).toEqual({ page: 1, limit: 25 })
    expect(paginationQuery.safeParse({ limit: "101" }).success).toBe(false)
    expect(paginationQuery.safeParse({ page: "0" }).success).toBe(false)
  })
})

describe("repository, rule, trust and user schemas", () => {
  it("requires review threshold below slop threshold", () => {
    expect(updateRepositoryBody.safeParse({ reviewThreshold: 30, slopThreshold: 60 }).success).toBe(
      true
    )
    expect(updateRepositoryBody.safeParse({ reviewThreshold: 60, slopThreshold: 60 }).success).toBe(
      false
    )
    expect(updateRepositoryBody.safeParse({}).success).toBe(false)
  })

  it("keeps rule weights in 0..30", () => {
    expect(updateRuleBody.safeParse({ weight: 12 }).success).toBe(true)
    expect(updateRuleBody.safeParse({ weight: 31 }).success).toBe(false)
    expect(updateRuleBody.safeParse({ weight: 2.5 }).success).toBe(false)
  })

  it("fills simulator defaults and rejects unknown rules", () => {
    expect(simulateBody.parse({ weights: { DESC_LLM_PHRASES: 12 } })).toMatchObject({
      days: 30,
      limit: 500
    })
    expect(simulateBody.safeParse({ weights: { MADE_UP: 3 } }).success).toBe(false)
  })

  it("requires a reason for trust entries", () => {
    expect(
      createTrustBody.safeParse({
        login: "build-bot-x",
        status: "DENOUNCED",
        reason: "Спам в 9 репозиториях"
      }).success
    ).toBe(true)
    expect(createTrustBody.safeParse({ login: "build-bot-x", status: "DENOUNCED" }).success).toBe(
      false
    )
  })

  it("accepts only known roles", () => {
    expect(updateRoleBody.safeParse({ role: "ADMIN" }).success).toBe(true)
    expect(updateRoleBody.safeParse({ role: "ROOT" }).success).toBe(false)
  })
})

describe("constants", () => {
  it("defines 20 rules mapped to 7 categories", () => {
    expect(RULE_CODES).toHaveLength(20)
    expect(new Set(Object.values(RULE_CATEGORY))).toEqual(new Set(CATEGORY_KEYS))
    expect(DEFAULT_WEIGHTS.AGENT_TRACE).toBe(0)
    expect(Object.values(DEFAULT_WEIGHTS).every((weight) => weight >= 0 && weight <= 30)).toBe(true)
  })

  it("orders the spectrum from llm to author", () => {
    expect(SPECTRUM_ORDER).toEqual([
      "llm",
      "traces",
      "branch",
      "diff",
      "commits",
      "description",
      "author"
    ])
    expect(emptyCategoryPoints()).toEqual({
      author: 0,
      description: 0,
      commits: 0,
      diff: 0,
      branch: 0,
      traces: 0,
      llm: 0
    })
  })
})

describe("OpenAPI", () => {
  it("can render every exported schema", () => {
    const registry = new OpenAPIRegistry()
    for (const [name, value] of Object.entries(shared)) {
      if (value && value._zod) {
        registry.register(name, value)
      }
    }
    const document = new OpenApiGeneratorV31(registry.definitions).generateDocument({
      openapi: "3.1.0",
      info: { title: "PRism", version: "test" }
    })
    const schemas = document.components.schemas
    expect(schemas.analysisReport).toBeDefined()
    expect(schemas.AnalysisReport ?? schemas.analysisReport).toBeDefined()
    expect(schemas.registerBody.additionalProperties).toBe(false)
  })
})
