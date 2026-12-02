import {
  CI_PATTERNS,
  CODE_EXTENSIONS,
  CONFIG_EXTENSIONS,
  DEPS_PATTERNS,
  DOC_PATTERNS,
  DOCKER_PATTERNS,
  LOCK_PATTERNS,
  SENSITIVE_PATTERNS,
  TEST_PATTERNS
} from "./dictionaries/file-patterns.js"

const C_LIKE = ["//", "/*", "*"]
const HASH = ["#"]
const PYTHON = ["#", '"""', "'''"]
const DASHES = ["--"]
const MARKUP = ["<!--"]

const COMMENT_MARKERS = {
  js: C_LIKE,
  jsx: C_LIKE,
  mjs: C_LIKE,
  cjs: C_LIKE,
  ts: C_LIKE,
  tsx: C_LIKE,
  mts: C_LIKE,
  cts: C_LIKE,
  go: C_LIKE,
  rs: C_LIKE,
  java: C_LIKE,
  kt: C_LIKE,
  kts: C_LIKE,
  scala: C_LIKE,
  c: C_LIKE,
  h: C_LIKE,
  cc: C_LIKE,
  cpp: C_LIKE,
  hpp: C_LIKE,
  cs: C_LIKE,
  swift: C_LIKE,
  m: C_LIKE,
  css: C_LIKE,
  scss: C_LIKE,
  php: [...C_LIKE, ...HASH],
  py: PYTHON,
  rb: HASH,
  sh: HASH,
  bash: HASH,
  yml: HASH,
  yaml: HASH,
  toml: HASH,
  ex: HASH,
  exs: HASH,
  sql: DASHES,
  lua: DASHES,
  html: MARKUP,
  xml: MARKUP,
  md: MARKUP,
  vue: [...MARKUP, ...C_LIKE],
  svelte: [...MARKUP, ...C_LIKE]
}

const DEFAULT_MARKERS = [...C_LIKE, ...HASH]

const matchesAny = (patterns, path) => patterns.some((pattern) => pattern.test(path))

export function fileExtension(path) {
  const name = path.split("/").pop() ?? ""
  const dot = name.lastIndexOf(".")
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ""
}

export function classifyFile(path) {
  if (matchesAny(LOCK_PATTERNS, path)) {
    return "lock"
  }
  if (matchesAny(CI_PATTERNS, path)) {
    return "ci"
  }
  if (matchesAny(TEST_PATTERNS, path)) {
    return "test"
  }
  if (matchesAny(DEPS_PATTERNS, path) || matchesAny(DOCKER_PATTERNS, path)) {
    return "config"
  }
  if (matchesAny(DOC_PATTERNS, path)) {
    return "doc"
  }
  const extension = fileExtension(path)
  if (CODE_EXTENSIONS.has(extension)) {
    return "code"
  }
  if (CONFIG_EXTENSIONS.has(extension)) {
    return "config"
  }
  return "other"
}

export function isSensitiveFile(path) {
  return matchesAny(SENSITIVE_PATTERNS, path)
}

export function isCommentLine(line, extension) {
  const text = line.trim()
  if (text === "" || text.startsWith("#!") || text.startsWith("#include")) {
    return false
  }
  const markers = COMMENT_MARKERS[extension] ?? DEFAULT_MARKERS
  return markers.some((marker) => text.startsWith(marker))
}

export function addedLines(patch) {
  if (!patch) {
    return []
  }
  return patch
    .split("\n")
    .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
    .map((line) => line.slice(1))
}

function roundRatio(value) {
  return Math.round(value * 10000) / 10000
}

export function computeDiffMetrics(files) {
  const metrics = {
    filesChanged: files.length,
    additions: 0,
    deletions: 0,
    codeFiles: 0,
    testFiles: 0,
    docFiles: 0,
    sensitiveFiles: [],
    addedCodeLines: 0,
    addedCommentLines: 0,
    commentRatio: 0,
    onlyDocs: false
  }
  for (const file of files) {
    const kind = file.kind ?? classifyFile(file.filename)
    metrics.additions += file.additions ?? 0
    metrics.deletions += file.deletions ?? 0
    if (isSensitiveFile(file.filename)) {
      metrics.sensitiveFiles.push(file.filename)
    }
    if (kind === "test") {
      metrics.testFiles += 1
    } else if (kind === "doc") {
      metrics.docFiles += 1
    } else if (kind === "code") {
      metrics.codeFiles += 1
      const extension = fileExtension(file.filename)
      const lines = addedLines(file.patch).filter((line) => line.trim() !== "")
      metrics.addedCodeLines += lines.length
      metrics.addedCommentLines += lines.filter((line) => isCommentLine(line, extension)).length
    }
  }
  metrics.commentRatio =
    metrics.addedCodeLines > 0 ? roundRatio(metrics.addedCommentLines / metrics.addedCodeLines) : 0
  metrics.onlyDocs = files.length > 0 && metrics.docFiles === files.length
  return metrics
}
