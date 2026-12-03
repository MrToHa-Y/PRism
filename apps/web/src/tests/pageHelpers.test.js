import { describe, expect, it } from "vitest"
import { auditCsv, auditDiff, groupByDay } from "@/features/audit/auditText.js"
import { categoryRules } from "@/features/landing/LandingSections.jsx"
import { changedSettings, previewShares } from "@/features/repositories/RepositorySettings.jsx"
import { describeAgent } from "@/features/settings/SecuritySettings.jsx"
import { sumQueues, systemHealth } from "@/pages/admin/AdminSystemPage.jsx"
import { acceptedShare, averageCategoryPoints } from "@/pages/app/ContributorPage.jsx"
import { median } from "@/pages/app/RepositoryPage.jsx"
import { groupRules } from "@/pages/public/RulesCatalogPage.jsx"

describe("каталог правил и лендинг", () => {
  const rules = [
    { code: "AUTHOR_PR_BURST", category: "author", weight: 20, enabled: true },
    { code: "AUTHOR_EMPTY_PROFILE", category: "author", weight: 5, enabled: true },
    { code: "DESC_EMOJI", category: "description", weight: 5, enabled: false }
  ]

  it("группирует правила по категориям и фильтрует по весу", () => {
    const groups = groupRules(rules, { heavyOnly: true })
    expect(groups.map((group) => [group.key, group.items.length, group.maxPoints])).toEqual([
      ["author", 1, 25],
      ["description", 0, 0]
    ])
  })

  it("суммирует веса категорий по умолчанию для спектральной таблицы", () => {
    const author = categoryRules().find((item) => item.key === "author")
    expect(author.codes).toHaveLength(4)
    expect(author.maxPoints).toBe(55)
    expect(categoryRules().find((item) => item.key === "traces").maxPoints).toBe(0)
  })
})

describe("репозиторий", () => {
  it("считает медиану скора", () => {
    expect(median([8, 78, 41])).toBe(41)
    expect(median([10, 20])).toBe(15)
    expect(median([])).toBeNull()
  })

  it("пересчитывает доли вердиктов на новых порогах", () => {
    const shares = previewShares([8, 14, 41, 66, 72, 78], {
      reviewThreshold: 30,
      slopThreshold: 70
    })
    expect(shares.CLEAN).toBeCloseTo(2 / 6)
    expect(shares.REVIEW).toBeCloseTo(2 / 6)
    expect(shares.SLOP).toBeCloseTo(2 / 6)
  })

  it("отправляет только изменённые поля настроек", () => {
    const initial = {
      reviewThreshold: 30,
      slopThreshold: 60,
      autoAnalyze: true,
      checkRunEnabled: false
    }
    expect(changedSettings(initial, { ...initial, slopThreshold: 65 })).toEqual({
      slopThreshold: 65
    })
  })
})

describe("контрибьютор и настройки", () => {
  it("усредняет баллы категорий по завершённым анализам", () => {
    const points = averageCategoryPoints([
      { status: "DONE", categoryPoints: { author: 30, description: 10 } },
      { status: "DONE", categoryPoints: { author: 10, description: 0 } },
      { status: "FAILED", categoryPoints: null }
    ])
    expect(points.author).toBe(20)
    expect(points.description).toBe(5)
  })

  it("считает долю принятых и оправданных PR без ожидающих", () => {
    expect(acceptedShare({ PENDING: 5, CONFIRMED_SLOP: 2, FALSE_POSITIVE: 1, ACCEPTED: 1 })).toBe(
      0.5
    )
    expect(acceptedShare({ PENDING: 3 })).toBeNull()
  })

  it("распознаёт браузер и систему сессии", () => {
    const agent = describeAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
    )
    expect(agent).toEqual({ label: "Chrome · Windows", mobile: false })
    expect(describeAgent(null).label).toBe("Неизвестное устройство")
  })
})

describe("аудит и система", () => {
  const items = [
    {
      id: 2,
      action: "rule.update",
      entity: "Rule",
      entityId: "7",
      before: { code: "DESC_LLM_PHRASES", weight: 10 },
      after: { code: "DESC_LLM_PHRASES", weight: 12 },
      requestId: "req-1",
      createdAt: "2026-12-02T14:32:00.000Z",
      actor: { email: "admin@prism.local", name: "mrtoha" }
    },
    {
      id: 1,
      action: "trust.create",
      entity: "TrustEntry",
      entityId: "1",
      before: null,
      after: { login: "build-bot-x", reason: "Инъекция, в описании" },
      requestId: null,
      createdAt: "2026-12-01T09:00:00.000Z",
      actor: null
    }
  ]

  it("показывает только изменившиеся поля", () => {
    expect(auditDiff(items[0].before, items[0].after)).toEqual([
      { key: "weight", before: "10", after: "12" }
    ])
  })

  it("группирует события по дням", () => {
    expect(groupByDay(items).map((group) => group.day)).toEqual(["2026-12-02", "2026-12-01"])
  })

  it("экранирует запятые и кавычки в CSV", () => {
    const lines = auditCsv(items).split("\n")
    expect(lines[0]).toBe("id,createdAt,actor,action,entity,entityId,before,after,requestId")
    expect(lines[2]).toContain("system,trust.create")
    expect(lines[2]).toContain('"{""login"":""build-bot-x"",""reason"":""Инъекция, в описании""}"')
  })

  it("собирает состояние системы", () => {
    expect(sumQueues({ analysis: { waiting: 2, active: 1 }, llm: { waiting: 1 } }, "waiting")).toBe(
      3
    )
    expect(systemHealth({ db: "ok", redis: "disabled" })).toEqual({
      ok: true,
      text: "Все системы работают"
    })
    expect(systemHealth({ db: "ok", redis: "down" }).text).toBe("Деградация: Redis недоступен")
  })
})
