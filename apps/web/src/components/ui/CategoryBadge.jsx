import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { categoryMeta } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import styles from "./CategoryBadge.module.css"

export function CategoryBadge({ category, size = "md", className }) {
  const meta = categoryMeta(category)
  return (
    <span
      className={cx(styles.badge, styles[size], className)}
      style={{ "--cat": meta.cssVar, "--cat-soft": meta.softVar }}
    >
      <CategoryGlyph category={category} size={size === "sm" ? 12 : 14} />
      {meta.label}
    </span>
  )
}

export default CategoryBadge
