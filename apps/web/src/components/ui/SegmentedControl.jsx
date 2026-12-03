import { cx } from "@/lib/cx.js"
import styles from "./SegmentedControl.module.css"
import { useRovingKeys } from "./Tabs.jsx"

export function SegmentedControl({ items, value, onChange, label, size = "md", className }) {
  const { refs, onKeyDown } = useRovingKeys(items, value, onChange)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx(styles.track, styles[size], className)}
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
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            className={cx(styles.segment, selected && styles.selected)}
            onClick={() => onChange(item.value)}
          >
            {item.icon ? <span className={styles.icon}>{item.icon}</span> : null}
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

export default SegmentedControl
