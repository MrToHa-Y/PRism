import { DEFAULT_WEIGHTS, RULE_CATEGORY, RULE_CODES } from "@prism/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { evaluateRule, runEngine } from "../../src/analyzer/engine.js"
import { getRuleModule, listRuleModules, ruleModules } from "../../src/analyzer/registry.js"
import { RULE_TEXTS } from "../../prisma/seed/rules.js"
import { commit, makeContext } from "../helpers/context.js"

const allRules = () =>
  RULE_CODES.map((code, index) => ({
    id: index + 1,
    code,
    category: RULE_CATEGORY[code],
    weight: DEFAULT_WEIGHTS[code],
    enabled: true,
    params: {}
  }))

const noisyContext = () =>
  makeContext({
    author: { accountAgeDays: 3, name: null, bio: null, ownRepos: 0, forkRepos: 2 },
    authorActivity: { prsLast24h: 30, reposLast24h: 20 },
    pr: { body: "Just a tweak", headRef: "claude/tweak" },
    commits: [commit("Tweak", { coAuthors: [{ name: "Claude", email: "noreply@anthropic.com" }] })]
  })

afterEach(() => {
  vi.restoreAllMocks()
})

describe("реестр правил", () => {
  it("содержит все 20 правил каталога с теми же категориями", () => {
    expect([...ruleModules.keys()].sort()).toEqual([...RULE_CODES].sort())
    for (const module of listRuleModules()) {
      expect(module.category).toBe(RULE_CATEGORY[module.code])
      expect(typeof module.evaluate).toBe("function")
    }
    expect(getRuleModule("NOPE")).toBeNull()
  })

  it("параметры по умолчанию совпадают с сидом и проходят свою схему", () => {
    for (const module of listRuleModules()) {
      expect(module.defaultParams).toEqual(RULE_TEXTS[module.code].params)
      expect(module.paramsSchema.safeParse(module.defaultParams).success).toBe(true)
    }
  })
})

describe("runEngine", () => {
  it("возвращает только сработавшие правила и следы ИИ", () => {
    const { signals, aiTraces } = runEngine(noisyContext(), allRules())
    expect(signals.map((signal) => signal.code)).toEqual([
      "AUTHOR_NEW_ACCOUNT",
      "AUTHOR_PR_BURST",
      "AUTHOR_EMPTY_PROFILE",
      "DESC_EMPTY",
      "DESC_NO_ISSUE",
      "AGENT_TRACE"
    ])
    expect(aiTraces).toEqual(["Co-Authored-By: Claude", "Ветка claude/tweak"])
    const burst = signals.find((signal) => signal.code === "AUTHOR_PR_BURST")
    expect(burst).toEqual({
      ruleId: 2,
      code: "AUTHOR_PR_BURST",
      category: "author",
      status: "TRIGGERED",
      strength: 1,
      points: 20,
      evidence: "30 PR в 20 репозиториев за сутки (порог 10)"
    })
    expect(signals.find((signal) => signal.code === "AGENT_TRACE").points).toBe(0)
  })

  it("пропускает выключенные правила и категорию llm", () => {
    const rules = allRules().map((rule) =>
      rule.code === "AUTHOR_PR_BURST" ? { ...rule, enabled: false } : rule
    )
    const ctx = { ...noisyContext(), llmOpinion: { claimsMatchDiff: false, confidence: 1 } }
    const codes = runEngine(ctx, rules).signals.map((signal) => signal.code)
    expect(codes).not.toContain("AUTHOR_PR_BURST")
    expect(codes).not.toContain("LLM_DESC_MISMATCH")
  })

  it("VOUCHED: авторские правила не вычисляются", () => {
    const codes = runEngine(noisyContext(), allRules(), {
      trust: { status: "VOUCHED" }
    }).signals.map((signal) => signal.category)
    expect(codes).not.toContain("author")
    expect(codes).toContain("description")
  })

  it("DENOUNCED не меняет набор сигналов", () => {
    const plain = runEngine(noisyContext(), allRules()).signals
    const denounced = runEngine(noisyContext(), allRules(), {
      trust: { status: "DENOUNCED" }
    }).signals
    expect(denounced).toEqual(plain)
  })

  it("параметры из БД перекрывают значения по умолчанию, вес — из БД", () => {
    const rules = [
      { id: 7, code: "AUTHOR_NEW_ACCOUNT", weight: 30, params: { minAccountAgeDays: 6 } }
    ]
    const [signal] = runEngine(noisyContext(), rules).signals
    expect(signal).toMatchObject({
      strength: 0.5,
      points: 15,
      evidence: "Аккаунт создан 3 дн. назад (порог 6)"
    })
  })

  it("исключение в правиле → сигнал ERROR, остальные правила работают", () => {
    vi.spyOn(getRuleModule("DESC_EMPTY"), "evaluate").mockImplementation(() => {
      throw new Error("сломалось")
    })
    const { signals } = runEngine(noisyContext(), allRules())
    expect(signals.find((signal) => signal.code === "DESC_EMPTY")).toEqual({
      ruleId: 5,
      code: "DESC_EMPTY",
      category: "description",
      status: "ERROR",
      strength: 0,
      points: 0,
      evidence: "Ошибка правила: сломалось"
    })
    expect(signals.some((signal) => signal.code === "AUTHOR_PR_BURST")).toBe(true)
  })

  it("невалидные параметры → ERROR с описанием поля", () => {
    const signal = evaluateRule(noisyContext(), {
      id: 1,
      code: "AUTHOR_NEW_ACCOUNT",
      weight: 15,
      params: { minAccountAgeDays: -5 }
    })
    expect(signal.status).toBe("ERROR")
    expect(signal.evidence).toMatch(/^Ошибка правила: некорректные параметры \(minAccountAgeDays: /)
  })

  it("неизвестный код → ERROR, категория берётся из записи", () => {
    expect(
      evaluateRule(noisyContext(), { id: 99, code: "OLD_RULE", category: "branch", weight: 5 })
    ).toMatchObject({
      status: "ERROR",
      category: "branch",
      evidence: "Ошибка правила: правило не найдено в реестре"
    })
    expect(evaluateRule(noisyContext(), { id: 98, code: "OLD_RULE", weight: 5 }).category).toBe(
      "diff"
    )
    expect(
      evaluateRule(noisyContext(), { id: 97, code: "AUTHOR_PR_BURST", weight: 20, params: null })
    ).toMatchObject({
      status: "TRIGGERED"
    })
  })

  it("правило вернуло пустой результат — сигнала нет", () => {
    vi.spyOn(getRuleModule("DESC_NO_ISSUE"), "evaluate").mockReturnValue(undefined)
    expect(evaluateRule(noisyContext(), { id: 9, code: "DESC_NO_ISSUE", weight: 5 })).toBeNull()
  })

  it("пустой список правил", () => {
    expect(runEngine(makeContext(), [])).toEqual({ signals: [], aiTraces: [] })
  })
})
