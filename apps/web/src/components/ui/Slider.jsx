import { useId, useState } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Slider.module.css"

export function Slider({
  id,
  label,
  value,
  onChange,
  min = 0,
  max = 30,
  step = 1,
  disabled = false,
  format = String,
  className
}) {
  const autoId = useId()
  const sliderId = id ?? autoId
  const [dragging, setDragging] = useState(false)
  const percent = ((value - min) / (max - min)) * 100
  return (
    <div className={cx(styles.root, disabled && styles.disabled, className)}>
      {label ? (
        <div className={styles.head}>
          <label htmlFor={sliderId} className={styles.label}>
            {label}
          </label>
          <output htmlFor={sliderId} className={styles.output}>
            {format(value)}
          </output>
        </div>
      ) : null}
      <div className={styles.track} style={{ "--fill": `${percent}%` }}>
        <span className={styles.fill} />
        {dragging ? (
          <span className={styles.bubble} style={{ left: `${percent}%` }}>
            {format(value)}
          </span>
        ) : null}
        <input
          id={sliderId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          className={styles.input}
          onChange={(event) => onChange(Number(event.target.value))}
          onPointerDown={() => setDragging(true)}
          onPointerUp={() => setDragging(false)}
          onBlur={() => setDragging(false)}
          aria-valuetext={format(value)}
        />
      </div>
    </div>
  )
}

export default Slider
