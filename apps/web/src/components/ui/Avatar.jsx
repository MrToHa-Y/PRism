import { useState } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Avatar.module.css"

function initials(name = "") {
  const parts = String(name)
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  if (!parts.length) {
    return "?"
  }
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[1][0]}`
  return letters.toUpperCase()
}

export function Avatar({ name, src, size = 32, className }) {
  const [failed, setFailed] = useState(false)
  const showImage = src && !failed
  return (
    <span
      className={cx(styles.avatar, className)}
      style={{ width: size, height: size, fontSize: size <= 24 ? 10 : size <= 32 ? 12 : 14 }}
      role="img"
      aria-label={name}
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  )
}

export default Avatar
