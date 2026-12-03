import { useId } from "react"

export function sparkPath(values, width, height, pad = 2) {
  if (values.length < 2) {
    return ""
  }
  const max = Math.max(1, ...values)
  const step = (width - pad * 2) / (values.length - 1)
  return values
    .map((value, index) => {
      const x = pad + index * step
      const y = height - pad - (value / max) * (height - pad * 2)
      return `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(" ")
}

export function Sparkline({ values = [], width = 120, height = 32, label }) {
  const uid = useId().replace(/:/g, "")
  const line = sparkPath(values, width, height)
  if (!line) {
    return null
  }
  const area = `${line} L${width - 2} ${height} L2 ${height} Z`
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
    >
      <defs>
        <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.16" />
          <stop offset="1" stopColor="var(--text-primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid}-fill)`} />
      <path
        d={line}
        fill="none"
        stroke="var(--text-primary)"
        strokeOpacity="0.8"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default Sparkline
