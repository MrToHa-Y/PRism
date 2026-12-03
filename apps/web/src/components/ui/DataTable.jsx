import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import { cx } from "@/lib/cx.js"
import { Checkbox } from "./Checkbox.jsx"
import styles from "./DataTable.module.css"
import { EmptyState } from "./EmptyState.jsx"
import { ErrorState } from "./ErrorState.jsx"
import { Skeleton } from "./Skeleton.jsx"

function SortIcon({ direction }) {
  if (direction === "asc") {
    return <ArrowUp size={14} strokeWidth={1.75} aria-hidden="true" />
  }
  if (direction === "desc") {
    return <ArrowDown size={14} strokeWidth={1.75} aria-hidden="true" />
  }
  return (
    <ChevronsUpDown size={14} strokeWidth={1.5} aria-hidden="true" className={styles.sortIdle} />
  )
}

export function DataTable({
  columns,
  rows = [],
  rowKey = (row) => row.id,
  caption,
  sort,
  onSortChange,
  selectable = false,
  selected = new Set(),
  onSelectionChange,
  onRowClick,
  rowClassName,
  loading = false,
  skeletonRows = 8,
  error,
  onRetry,
  empty,
  density = "comfortable",
  className
}) {
  const keys = rows.map(rowKey)
  const allSelected = keys.length > 0 && keys.every((key) => selected.has(key))
  const someSelected = keys.some((key) => selected.has(key))
  const colSpan = columns.length + (selectable ? 1 : 0)

  const toggleAll = () => {
    const next = new Set(selected)
    keys.forEach((key) => (allSelected ? next.delete(key) : next.add(key)))
    onSelectionChange?.(next)
  }

  const toggleRow = (key) => {
    const next = new Set(selected)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    onSelectionChange?.(next)
  }

  const changeSort = (column) => {
    if (!column.sortable || !onSortChange) {
      return
    }
    const sortKey = column.sortKey ?? column.key
    const direction = sort?.key === sortKey && sort.direction === "desc" ? "asc" : "desc"
    onSortChange({ key: sortKey, direction })
  }

  let body
  if (error) {
    body = (
      <tr>
        <td colSpan={colSpan} className={styles.stateCell}>
          <ErrorState error={error} onRetry={onRetry} compact />
        </td>
      </tr>
    )
  } else if (loading) {
    body = Array.from({ length: skeletonRows }, (_, index) => (
      <tr key={`skeleton-${index}`} className={styles.row} aria-hidden="true">
        {selectable ? (
          <td className={styles.selectCell}>
            <Skeleton width={16} height={16} />
          </td>
        ) : null}
        {columns.map((column) => (
          <td key={column.key} className={cx(styles.cell, column.align === "end" && styles.end)}>
            <Skeleton height={12} width={column.skeletonWidth ?? "70%"} />
          </td>
        ))}
      </tr>
    ))
  } else if (!rows.length) {
    body = (
      <tr>
        <td colSpan={colSpan} className={styles.stateCell}>
          {empty ?? <EmptyState title="Пока пусто" compact />}
        </td>
      </tr>
    )
  } else {
    body = rows.map((row, index) => {
      const key = keys[index]
      const isSelected = selected.has(key)
      return (
        <tr
          key={key}
          className={cx(
            styles.row,
            onRowClick && styles.clickable,
            isSelected && styles.selected,
            rowClassName?.(row)
          )}
          onClick={onRowClick ? (event) => onRowClick(row, event) : undefined}
          aria-selected={selectable ? isSelected : undefined}
        >
          {selectable ? (
            <td className={styles.selectCell} onClick={(event) => event.stopPropagation()}>
              <Checkbox
                checked={isSelected}
                onChange={() => toggleRow(key)}
                aria-label={`Выбрать строку ${index + 1}`}
              />
            </td>
          ) : null}
          {columns.map((column) => (
            <td
              key={column.key}
              className={cx(
                styles.cell,
                column.align === "end" && styles.end,
                column.numeric && styles.numeric,
                column.className
              )}
            >
              {column.render ? column.render(row) : row[column.key]}
            </td>
          ))}
        </tr>
      )
    })
  }

  return (
    <div className={cx(styles.wrap, styles[density], className)}>
      <table className={styles.table} aria-busy={loading || undefined}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {selectable ? (
              <th scope="col" className={styles.selectCell}>
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected && !allSelected}
                  onChange={toggleAll}
                  disabled={!rows.length || loading}
                  aria-label="Выбрать все строки"
                />
              </th>
            ) : null}
            {columns.map((column) => {
              const sortKey = column.sortKey ?? column.key
              const direction = sort?.key === sortKey ? sort.direction : null
              return (
                <th
                  key={column.key}
                  scope="col"
                  style={{ width: column.width }}
                  className={cx(styles.head, column.align === "end" && styles.end)}
                  aria-sort={
                    direction ? (direction === "asc" ? "ascending" : "descending") : undefined
                  }
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      className={styles.sortButton}
                      onClick={() => changeSort(column)}
                    >
                      {column.header}
                      <SortIcon direction={direction} />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  )
}

export default DataTable
