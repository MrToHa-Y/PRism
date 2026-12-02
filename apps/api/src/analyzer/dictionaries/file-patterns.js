export const LOCK_PATTERNS = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)npm-shrinkwrap\.json$/,
  /(^|\/)yarn\.lock$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /(^|\/)bun\.lockb?$/,
  /(^|\/)poetry\.lock$/,
  /(^|\/)Pipfile\.lock$/,
  /(^|\/)Cargo\.lock$/,
  /(^|\/)go\.sum$/,
  /(^|\/)Gemfile\.lock$/,
  /(^|\/)composer\.lock$/
]

export const CI_PATTERNS = [
  /^\.github\/workflows\//,
  /^\.github\/actions\//,
  /(^|\/)\.gitlab-ci\.ya?ml$/,
  /(^|\/)Jenkinsfile$/,
  /^\.circleci\//,
  /(^|\/)azure-pipelines\.ya?ml$/,
  /(^|\/)\.travis\.ya?ml$/
]

export const DEPS_PATTERNS = [
  /(^|\/)package\.json$/,
  /(^|\/)requirements[\w.-]*\.txt$/,
  /(^|\/)pyproject\.toml$/,
  /(^|\/)setup\.py$/,
  /(^|\/)Pipfile$/,
  /(^|\/)go\.mod$/,
  /(^|\/)Cargo\.toml$/,
  /(^|\/)Gemfile$/,
  /(^|\/)pom\.xml$/,
  /(^|\/)build\.gradle(\.kts)?$/,
  /(^|\/)composer\.json$/
]

export const DOCKER_PATTERNS = [
  /(^|\/)Dockerfile(\.[\w-]+)?$/,
  /(^|\/)docker-compose[\w.-]*\.ya?ml$/,
  /(^|\/)compose\.ya?ml$/,
  /(^|\/)\.dockerignore$/
]

export const TEST_PATTERNS = [
  /(^|\/)tests?\//,
  /(^|\/)__tests__\//,
  /(^|\/)spec\//,
  /\.test\.[\w]+$/,
  /\.spec\.[\w]+$/,
  /(^|\/)test_[\w]+\.py$/,
  /_test\.(go|py)$/
]

export const DOC_PATTERNS = [
  /(^|\/)README[\w.-]*$/i,
  /(^|\/)CHANGELOG[\w.-]*$/i,
  /(^|\/)CONTRIBUTING[\w.-]*$/i,
  /(^|\/)LICENSE[\w.-]*$/i,
  /^docs?\//,
  /\.(md|mdx|rst|adoc|txt)$/i
]

export const CODE_EXTENSIONS = new Set([
  "js",
  "jsx",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "mts",
  "cts",
  "py",
  "go",
  "rs",
  "java",
  "kt",
  "kts",
  "scala",
  "rb",
  "php",
  "c",
  "h",
  "cc",
  "cpp",
  "hpp",
  "cs",
  "swift",
  "m",
  "sh",
  "bash",
  "sql",
  "lua",
  "ex",
  "exs",
  "vue",
  "svelte"
])

export const CONFIG_EXTENSIONS = new Set([
  "json",
  "yml",
  "yaml",
  "toml",
  "ini",
  "cfg",
  "conf",
  "xml",
  "properties",
  "env"
])

export const SENSITIVE_PATTERNS = [
  ...CI_PATTERNS,
  ...DEPS_PATTERNS,
  ...LOCK_PATTERNS,
  ...DOCKER_PATTERNS
]
