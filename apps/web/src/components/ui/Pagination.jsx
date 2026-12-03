import { ChevronLeft, ChevronRight } from "lucide-react"
import { cx } from "@/lib/cx.js"
import { formatNumber } from "@/lib/format.js"
import styles from "./Pagination.module.css"
import { Select } from "./Select.jsx"

export function pageList(page, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }
  const pages = new Set([1, totalPages, page - 1, page, page + 1])
  if (page <= 3) {
    ;[2, 3, 4].forEach((value) => pages.add(value))
  }
  if (page >= totalPages - 2) {
    ;[totalPages - 3, totalPages - 2, totalPages - 1].forEach((value) => pages.add(value))
  }
  const sorted = [...pages]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b)
  const result = []
  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) {
      result.push(`gap-${value}`)
    }
    result.push(value)
  })
  return result
}

const SIZES = [10, 25, 50, 100]

export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, className }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return (
    <nav className={cx(styles.root, className)} aria-label="Страницы">
      <p className={styles.summary}>
        Показано{" "}
        <span className="tnum">
          {formatNumber(from)}–{formatNumber(to)}
        </span>{" "}
        из <span className="tnum">{formatNumber(total)}</span>
      </p>
      <div className={styles.controls}>
        {onPageSizeChange ? (
          <Select
            size="sm"
            className={styles.size}
            value={pageSize}
            onChange={onPageSizeChange}
            options={SIZES.map((value) => ({ value, label: `${value} на странице` }))}
          />
        ) : null}
        <ul className={styles.pages}>
          <li>
            <button
              type="button"
              className={styles.page}
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              aria-label="Предыдущая страница"
            >
              <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </li>
          {pageList(page, totalPages).map((item) =>
            typeof item === "string" ? (
              <li key={item} className={styles.gap} aria-hidden="true">
                …
              </li>
            ) : (
              <li key={item}>
                <button
                  type="button"
                  className={cx(styles.page, item === page && styles.current)}
                  aria-current={item === page ? "page" : undefined}
                  onClick={() => onPageChange(item)}
                >
                  {item}
                </button>
              </li>
            )
          )}
          <li>
            <button
              type="button"
              className={styles.page}
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              aria-label="Следующая страница"
            >
              <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
    </nav>
  )
}

export default Pagination
