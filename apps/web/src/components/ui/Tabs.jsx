import { useId, useRef } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Tabs.module.css"

export function useRovingKeys(items, value, onChange) {
  const refs = useRef([])
  const onKeyDown = (event) => {
    const enabled = items.filter((item) => !item.disabled)
    const index = enabled.findIndex((item) => item.value === value)
    let next = null
    if (event.key === "ArrowRight") {
      next = enabled[(index + 1) % enabled.length]
    } else if (event.key === "ArrowLeft") {
      next = enabled[(index - 1 + enabled.length) % enabled.length]
    } else if (event.key === "Home") {
      next = enabled[0]
    } else if (event.key === "End") {
      next = enabled.at(-1)
    }
    if (next) {
      event.preventDefault()
      onChange(next.value)
      refs.current[items.indexOf(next)]?.focus()
    }
  }
  return { refs, onKeyDown }
}

export function Tabs({ items, value, onChange, label, className }) {
  const id = useId()
  const { refs, onKeyDown } = useRovingKeys(items, value, onChange)
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(styles.tabs, className)}
      onKeyDown={onKeyDown}
    >
      {items.map((item, index) => {
        const selected = item.value === value
        return (
          <button
            key={item.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            id={`${id}-tab-${item.value}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={item.panelId}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            className={cx(styles.tab, selected && styles.selected)}
            onClick={() => onChange(item.value)}
          >
            {item.label}
            {item.count !== undefined ? <span className={styles.count}>{item.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs
