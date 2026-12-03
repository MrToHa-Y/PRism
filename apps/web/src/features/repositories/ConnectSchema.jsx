import { useSvgId } from "@/hooks/useSvgId.js"
import styles from "./Repositories.module.css"

const NODES = [
  { x: 20, label: "GitHub" },
  { x: 140, label: "вебхук" },
  { x: 260, label: "призма" },
  { x: 380, label: "Входящие" }
]

export function ConnectSchema() {
  const uid = useSvgId("schema")
  return (
    <svg
      className={styles.schema}
      viewBox="0 0 440 140"
      role="img"
      aria-label="GitHub отправляет вебхук, PRism пропускает PR через призму, анализ появляется во Входящих"
    >
      <defs>
        <linearGradient id={`${uid}-beam`} x1="0" x2="1">
          <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.15" />
          <stop offset="1" stopColor="var(--text-primary)" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <line x1="44" y1="60" x2="252" y2="60" stroke={`url(#${uid}-beam)`} strokeWidth="1.5" />
      {["author", "description", "commits", "diff", "branch", "traces", "llm"].map((key, index) => (
        <line
          key={key}
          x1="282"
          y1="60"
          x2="372"
          y2={42 + index * 6}
          stroke={`var(--spectrum-${key})`}
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.85"
        />
      ))}
      <rect x="20" y="44" width="32" height="32" rx="8" className={styles.schemaNode} />
      <path d="M36 52v16M28 60h16" stroke="var(--text-secondary)" strokeWidth="1.5" />
      <circle cx="152" cy="60" r="10" className={styles.schemaNode} />
      <path d="M260 40 L282 78 L238 78 Z" className={styles.schemaPrism} />
      <rect x="380" y="40" width="40" height="40" rx="8" className={styles.schemaNode} />
      <path d="M390 54h20M390 60h14M390 66h18" stroke="var(--text-secondary)" strokeWidth="1.5" />
      {NODES.map((node, index) => (
        <text
          key={node.label}
          x={[36, 152, 260, 400][index]}
          y="110"
          textAnchor="middle"
          className={styles.schemaLabel}
        >
          {node.label}
        </text>
      ))}
    </svg>
  )
}

export default ConnectSchema
