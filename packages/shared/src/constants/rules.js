const CATALOG = [
  ["AUTHOR_NEW_ACCOUNT", "author", 15],
  ["AUTHOR_PR_BURST", "author", 20],
  ["AUTHOR_LOW_MERGE_RATIO", "author", 15],
  ["AUTHOR_EMPTY_PROFILE", "author", 5],
  ["DESC_EMPTY", "description", 10],
  ["DESC_VERBOSE", "description", 8],
  ["DESC_LLM_PHRASES", "description", 10],
  ["DESC_EMOJI", "description", 5],
  ["DESC_NO_ISSUE", "description", 5],
  ["PROMPT_INJECTION", "description", 20],
  ["COMMIT_VERBOSE", "commits", 5],
  ["COMMIT_AUTHOR_MISMATCH", "commits", 8],
  ["DIFF_HUGE_FIRST", "diff", 10],
  ["DIFF_COMMENT_RATIO", "diff", 10],
  ["DIFF_TRIVIAL_DOCS", "diff", 8],
  ["DIFF_SENSITIVE_PATHS", "diff", 15],
  ["DIFF_NO_TESTS", "diff", 5],
  ["BRANCH_FROM_DEFAULT", "branch", 5],
  ["AGENT_TRACE", "traces", 0],
  ["LLM_DESC_MISMATCH", "llm", 15]
]

export const RULE_CODES = CATALOG.map(([code]) => code)

export const RULE_CATEGORY = Object.fromEntries(CATALOG.map(([code, category]) => [code, category]))

export const DEFAULT_WEIGHTS = Object.fromEntries(CATALOG.map(([code, , weight]) => [code, weight]))

export const MAX_RULE_WEIGHT = 30
