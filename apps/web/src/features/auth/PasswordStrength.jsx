import { cx } from "@/lib/cx.js"
import styles from "./PasswordStrength.module.css"

const LABELS = ["Слабый", "Средний", "Хороший", "Надёжный"]

export function passwordStrength(value = "") {
  const checks = [
    { ok: value.length >= 8, hint: "от 8 символов" },
    { ok: /\p{L}/u.test(value), hint: "буква" },
    { ok: /\d/.test(value), hint: "цифра" },
    { ok: value.length >= 12 || /[^\p{L}\d\s]/u.test(value), hint: "12+ символов или спецсимвол" }
  ]
  const passed = checks.filter((check) => check.ok).length
  const level = value ? Math.max(1, passed) : 0
  return {
    level,
    label: level ? LABELS[level - 1] : "",
    missing: checks.filter((check) => !check.ok).map((check) => check.hint)
  }
}

export function PasswordStrength({ value }) {
  const { level, label, missing } = passwordStrength(value)
  return (
    <div className={styles.root} aria-live="polite">
      <div className={styles.segments} aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span key={segment} className={cx(styles.segment, segment <= level && styles.filled)} />
        ))}
      </div>
      <p className={styles.caption}>
        {level ? (
          <>
            <span className={styles.label}>{label}</span>
            {missing.length ? (
              <span className={styles.hint}> · не хватает: {missing.join(", ")}</span>
            ) : null}
          </>
        ) : (
          <span className={styles.hint}>Буквы, цифры и от 8 символов</span>
        )}
      </p>
    </div>
  )
}

export default PasswordStrength
