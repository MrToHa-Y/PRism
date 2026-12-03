import { CATEGORIES, CATEGORY_KEYS, SPECTRUM_ORDER } from "@prism/shared"

const byKey = new Map(CATEGORIES.map((category) => [category.key, category]))

export { CATEGORY_KEYS, SPECTRUM_ORDER }

export function categoryMeta(key) {
  const category = byKey.get(key)
  return {
    key,
    label: category?.label ?? key,
    order: category?.order ?? 0,
    cssVar: `var(--spectrum-${key})`,
    softVar: `var(--spectrum-${key}-soft)`,
    glowVar: `var(--spectrum-${key}-glow)`,
    glyph: key
  }
}

export function categoryList() {
  return CATEGORY_KEYS.map(categoryMeta)
}

export function describeCategoryPoints(categoryPoints = {}) {
  return CATEGORY_KEYS.map((key) => ({
    ...categoryMeta(key),
    points: Number(categoryPoints[key] ?? 0)
  }))
}
