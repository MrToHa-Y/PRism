const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round"
}

const GLYPHS = {
  author: (
    <>
      <circle cx="8" cy="5.25" r="2.5" {...STROKE} />
      <path d="M3 13.75c0-2.9 2.24-4.75 5-4.75s5 1.85 5 4.75" {...STROKE} />
    </>
  ),
  description: <path d="M2.5 4.5h11M2.5 8h8M2.5 11.5h5" {...STROKE} />,
  commits: (
    <>
      <path d="M8 1.75v2.25M8 7v2M8 12v2.25" {...STROKE} />
      <circle cx="8" cy="5.5" r="1.5" {...STROKE} />
      <circle cx="8" cy="10.5" r="1.5" {...STROKE} />
    </>
  ),
  diff: <path d="M2.25 8h4M4.25 6v4M8 2.75v10.5M9.75 8h4" {...STROKE} />,
  branch: <path d="M8 14.25V8.5M8 8.5 4 2.25M8 8.5l4-6.25" {...STROKE} />,
  traces: (
    <>
      <circle cx="3.5" cy="8" r="2" fill="currentColor" />
      <circle cx="8.5" cy="8" r="1.4" fill="currentColor" />
      <circle cx="12.5" cy="8" r="0.9" fill="currentColor" />
    </>
  ),
  llm: (
    <>
      <path d="M8 2 14 8 8 14 2 8Z" {...STROKE} />
      <circle cx="8" cy="8" r="1.1" fill="currentColor" />
    </>
  )
}

export function CategoryGlyph({ category, size = 16, colored = true, className, style, title }) {
  const glyph = GLYPHS[category]
  if (!glyph) {
    return null
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={className}
      style={{ color: colored ? `var(--spectrum-${category})` : undefined, flex: "none", ...style }}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {glyph}
    </svg>
  )
}

export function CategoryGlyphPaths({ category }) {
  return GLYPHS[category] ?? null
}

export default CategoryGlyph
