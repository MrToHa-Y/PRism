import emptyProfile from "./rules/author/empty-profile.js"
import lowMergeRatio from "./rules/author/low-merge-ratio.js"
import newAccount from "./rules/author/new-account.js"
import prBurst from "./rules/author/pr-burst.js"
import fromDefault from "./rules/branch/from-default.js"
import authorMismatch from "./rules/commits/author-mismatch.js"
import commitVerbose from "./rules/commits/verbose.js"
import descEmoji from "./rules/description/emoji.js"
import descEmpty from "./rules/description/empty.js"
import llmPhrases from "./rules/description/llm-phrases.js"
import noIssue from "./rules/description/no-issue.js"
import promptInjection from "./rules/description/prompt-injection.js"
import descVerbose from "./rules/description/verbose.js"
import commentRatio from "./rules/diff/comment-ratio.js"
import hugeFirst from "./rules/diff/huge-first.js"
import noTests from "./rules/diff/no-tests.js"
import sensitivePaths from "./rules/diff/sensitive-paths.js"
import trivialDocs from "./rules/diff/trivial-docs.js"
import descMismatch from "./rules/llm/desc-mismatch.js"
import agentTrace from "./rules/traces/agent-trace.js"

const MODULES = [
  newAccount,
  prBurst,
  lowMergeRatio,
  emptyProfile,
  descEmpty,
  descVerbose,
  llmPhrases,
  descEmoji,
  noIssue,
  promptInjection,
  commitVerbose,
  authorMismatch,
  hugeFirst,
  commentRatio,
  trivialDocs,
  sensitivePaths,
  noTests,
  fromDefault,
  agentTrace,
  descMismatch
]

export const ruleModules = new Map(MODULES.map((module) => [module.code, module]))

export function getRuleModule(code) {
  return ruleModules.get(code) ?? null
}

export function listRuleModules() {
  return [...ruleModules.values()]
}
