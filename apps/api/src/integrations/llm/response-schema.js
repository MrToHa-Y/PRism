import { z } from "@prism/shared"

export const llmResponseSchema = z
  .object({
    claimsMatchDiff: z.boolean(),
    confidence: z.number().min(0).max(1),
    reasons: z.array(z.string().trim().min(1).max(300)).min(1).max(5)
  })
  .strip()

function parseLoose(text) {
  const trimmed = String(text ?? "").trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
    if (fenced) {
      return JSON.parse(fenced[1])
    }
    const start = trimmed.indexOf("{")
    const end = trimmed.lastIndexOf("}")
    if (start < 0 || end <= start) {
      throw new Error("no json")
    }
    return JSON.parse(trimmed.slice(start, end + 1))
  }
}

export function parseLlmResponse(text) {
  let data
  try {
    data = parseLoose(text)
  } catch {
    throw new Error("Ответ LLM не является JSON")
  }
  const parsed = llmResponseSchema.safeParse(data)
  if (!parsed.success) {
    throw new Error("Ответ LLM не соответствует схеме")
  }
  return parsed.data
}
