import { cx } from "@/lib/cx.js"
import styles from "./Skeleton.module.css"

export function Skeleton({
  width,
  height = 16,
  radius = "var(--radius-xs)",
  circle = false,
  className,
  style
}) {
  return (
    <span
      className={cx(styles.skeleton, className)}
      aria-hidden="true"
      style={{
        width: circle ? height : width,
        height,
        borderRadius: circle ? "50%" : radius,
        ...style
      }}
    />
  )
}

export function SkeletonText({ lines = 3, className }) {
  return (
    <span className={cx(styles.text, className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} height={12} width={index === lines - 1 ? "60%" : "100%"} />
      ))}
    </span>
  )
}

export function LoadingRegion({ label = "Загрузка", children }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export default Skeleton
