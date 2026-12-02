export const CATEGORIES = [
  { key: "author", label: "Автор", order: 0, physicalOrder: 6 },
  { key: "description", label: "Описание", order: 1, physicalOrder: 5 },
  { key: "commits", label: "Коммиты", order: 2, physicalOrder: 4 },
  { key: "diff", label: "Дифф", order: 3, physicalOrder: 3 },
  { key: "branch", label: "Ветка", order: 4, physicalOrder: 2 },
  { key: "traces", label: "Следы ИИ", order: 5, physicalOrder: 1 },
  { key: "llm", label: "Мнение LLM", order: 6, physicalOrder: 0 }
]

export const CATEGORY_KEYS = CATEGORIES.map((category) => category.key)

export const SPECTRUM_ORDER = [...CATEGORIES]
  .sort((a, b) => a.physicalOrder - b.physicalOrder)
  .map((category) => category.key)

export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((category) => [category.key, category.label])
)

export function emptyCategoryPoints() {
  return Object.fromEntries(CATEGORY_KEYS.map((key) => [key, 0]))
}
