import { describe, expect, it } from "vitest"
import { buildComment, commentItems } from "../../src/services/comment.service.js"

const signal = (code, category, points, howToAvoid, extra = {}) => ({
  status: "TRIGGERED",
  points,
  evidence: `доказательство ${code}`,
  rule: { code, category, howToAvoid },
  ...extra
})

const report = (overrides = {}) => ({
  verdict: "SLOP",
  repository: { fullName: "openfield/tinyparse" },
  signals: [
    signal("AUTHOR_PR_BURST", "author", 17, "Не отправляйте десятки PR за день"),
    signal("DESC_LLM_PHRASES", "description", 10, "Пишите своими словами"),
    signal("DIFF_COMMENT_RATIO", "diff", 10, "Оставляйте только нужные комментарии."),
    signal("DESC_VERBOSE", "description", 8, "Сократите описание"),
    signal("DESC_NO_ISSUE", "description", 5, "Добавьте строку `Fixes #123`"),
    signal("COMMIT_VERBOSE", "commits", 5, "Сократите сообщение коммита"),
    signal("AGENT_TRACE", "traces", 0, "Ничего делать не нужно"),
    signal("DESC_EMPTY", "description", 0, "Ошибка", { status: "ERROR" })
  ],
  ...overrides
})

describe("buildComment", () => {
  it("neutral: до 4 пунктов по убыванию баллов, без author-правил, следов ИИ и ошибок", () => {
    const { markdown, tone } = buildComment(report())
    expect(tone).toBe("neutral")
    expect(markdown).toMatch(/^Спасибо за вклад в openfield\/tinyparse!/)
    expect(markdown.match(/^- /gm)).toHaveLength(4)
    expect(markdown).toContain("- Пишите своими словами.")
    expect(markdown).toContain("- Оставляйте только нужные комментарии.")
    expect(markdown).not.toContain("десятки PR")
    expect(markdown).not.toContain("Ничего делать не нужно")
    expect(markdown).toContain("Критерии проверки открыты: http://localhost:5173/rules")
    expect(markdown).toContain("PR посмотрит человек")
  })

  it("short — 2 пункта, detailed — все пункты с evidence", () => {
    expect(buildComment(report(), "short").markdown.match(/^- /gm)).toHaveLength(2)
    const detailed = buildComment(report(), "detailed").markdown
    expect(detailed.match(/^- /gm)).toHaveLength(5)
    expect(detailed).toContain("Сейчас: доказательство DESC_VERBOSE.")
  })

  it("нет слова «слоп» ни в одном тоне", () => {
    for (const tone of ["short", "neutral", "detailed"]) {
      expect(buildComment(report(), tone).markdown.toLowerCase()).not.toMatch(/сл[оa]п|slop/)
    }
  })

  it("CLEAN или нечего советовать — благодарность", () => {
    const thanks =
      "Спасибо за вклад в openfield/tinyparse! Автоматическая проверка замечаний не нашла."
    expect(buildComment(report({ verdict: "CLEAN" })).markdown).toBe(thanks)
    const onlyAuthor = report({ signals: [signal("AUTHOR_NEW_ACCOUNT", "author", 8, "x")] })
    expect(buildComment(onlyAuthor).markdown).toBe(thanks)
  })

  it("неизвестный тон работает как neutral", () => {
    expect(commentItems(report(), "loud")).toHaveLength(4)
  })
})
