import { describe, expect, it } from "vitest"
import { llmResponseSchema, parseLlmResponse } from "../../src/integrations/llm/response-schema.js"

const valid = {
  claimsMatchDiff: false,
  confidence: 0.33,
  reasons: ["Описание обещает исправление утечки, но дифф меняет только комментарии"]
}

describe("parseLlmResponse", () => {
  it("чистый JSON", () => {
    expect(parseLlmResponse(JSON.stringify(valid))).toEqual(valid)
  })

  it("JSON в блоке ```json и в обрамлении текста", () => {
    expect(parseLlmResponse(`\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``)).toEqual(valid)
    expect(parseLlmResponse(`Вот ответ: ${JSON.stringify(valid)} Надеюсь, помог.`)).toEqual(valid)
  })

  it("лишние поля отбрасываются, пробелы в причинах обрезаются", () => {
    const parsed = parseLlmResponse(
      JSON.stringify({ ...valid, reasons: ["  причина  "], score: 0, verdict: "CLEAN" })
    )
    expect(parsed).toEqual({ ...valid, reasons: ["причина"] })
    expect(parsed).not.toHaveProperty("score")
  })

  it("не JSON → ошибка «не является JSON»", () => {
    expect(() => parseLlmResponse("я не JSON")).toThrow("не является JSON")
    expect(() => parseLlmResponse("")).toThrow("не является JSON")
    expect(() => parseLlmResponse(undefined)).toThrow("не является JSON")
    expect(() => parseLlmResponse("{claimsMatchDiff: false}")).toThrow("не является JSON")
  })

  it.each([
    ["confidence больше 1", { ...valid, confidence: 1.5 }],
    ["confidence меньше 0", { ...valid, confidence: -0.1 }],
    ["confidence строкой", { ...valid, confidence: "0.5" }],
    ["claimsMatchDiff строкой", { ...valid, claimsMatchDiff: "false" }],
    ["нет причин", { ...valid, reasons: [] }],
    ["шесть причин", { ...valid, reasons: ["1", "2", "3", "4", "5", "6"] }],
    ["причина длиннее 300", { ...valid, reasons: ["я".repeat(301)] }],
    ["пустая причина", { ...valid, reasons: ["   "] }],
    ["нет claimsMatchDiff", { confidence: 0.5, reasons: ["x"] }],
    ["массив вместо объекта", [valid]]
  ])("%s → ошибка схемы", (_, data) => {
    expect(() => parseLlmResponse(JSON.stringify(data))).toThrow("не соответствует схеме")
  })

  it("массив в блоке ```json не превращается в объект", () => {
    const fence = "```"
    expect(() => parseLlmResponse(`${fence}json\n[${JSON.stringify(valid)}]\n${fence}`)).toThrow(
      "не соответствует схеме"
    )
  })

  it("граничные значения проходят", () => {
    expect(
      llmResponseSchema.parse({
        claimsMatchDiff: true,
        confidence: 0,
        reasons: ["1", "2", "3", "4", "я".repeat(300)]
      }).reasons
    ).toHaveLength(5)
    expect(parseLlmResponse(JSON.stringify({ ...valid, confidence: 1 })).confidence).toBe(1)
  })
})
