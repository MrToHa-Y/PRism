import {
  computeScore,
  finalizeVerdict,
  pointsFor,
  clampStrength
} from "../../src/analyzer/scoring.js"
import { ENGINE_VERSION } from "../../src/config/version.js"
import { rulesHash } from "../../src/services/rule.service.js"
import { addDays, startOfDayUtc } from "../../src/utils/time.js"
import { between, chance, hex, int, mulberry32, pick, weighted } from "./random.js"

export const HISTORY_SEED = 2026
export const HISTORY_DAYS = 60

const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

const REPOSITORY_SHARES = [
  ["openfield/tinyparse", 55],
  ["openfield/kvcache", 30],
  ["mrtoha/prism", 15]
]

const FIRST_PR_NUMBER = { "openfield/tinyparse": 100, "openfield/kvcache": 100, "mrtoha/prism": 1 }

const PROFILE_SHARES = [
  ["clean", 58],
  ["noise", 9.5],
  ["borderline", 9.5],
  ["slop", 23]
]

const CLEAN_AUTHORS = [
  "mkozlov",
  "lena-dev",
  "tchen",
  "a-petrova",
  "rbrooks",
  "ivanov-s",
  "jmartin",
  "k-nakamura",
  "dsilva",
  "ole-h"
]

const BORDERLINE_AUTHORS = ["sam-k", "fresh-dev-21", "m-ali", "tchen", "lena-dev", "nova-patch"]

const SLOP_AUTHORS = [
  "quantum-dev-7731",
  "code-helper-2026",
  "build-bot-x",
  "ai-contrib-4410",
  "devmaster-9001",
  "opensrc-hero-22",
  "pr-wizard-77",
  "neo-coder-3141"
]

const AGENT_TRACES = ["Co-Authored-By: Copilot", "Co-Authored-By: Claude", "Co-Authored-By: Cursor"]

const PROFILES = {
  clean: {
    authors: CLEAN_AUTHORS,
    accountAgeDays: [400, 3200],
    titles: [
      "Fix off-by-one in range iterator",
      "Handle empty input in tokenizer",
      "Add benchmark for streaming reader",
      "Document escape sequences in README",
      "Fix race in cache eviction",
      "Support custom delimiters",
      "Reduce allocations in hot path",
      "Fix typo in error message",
      "Add test for nested arrays",
      "Fix TTL overflow on 32-bit builds",
      "Expose parser version constant",
      "Skip BOM at the start of input"
    ],
    size: { files: [1, 6], additions: [4, 160] },
    signals: [
      ["DESC_NO_ISSUE", 0.45, [1, 1]],
      ["DIFF_NO_TESTS", 0.3, [0.3, 0.8]],
      ["DIFF_HUGE_FIRST", 0.12, [0.3, 0.7]],
      ["DESC_VERBOSE", 0.15, [0.2, 0.6]],
      ["BRANCH_FROM_DEFAULT", 0.08, [1, 1]],
      ["COMMIT_VERBOSE", 0.08, [0.2, 0.6]],
      ["AGENT_TRACE", 0.12, [1, 1]]
    ],
    decided: 0.5,
    decisions: [["ACCEPTED", 1]]
  },
  noise: {
    authors: [...CLEAN_AUTHORS.slice(0, 6), ...BORDERLINE_AUTHORS],
    accountAgeDays: [200, 2500],
    titles: [
      "Rewrite configuration loader",
      "Add async iterator support",
      "Migrate tests to node:test",
      "Refactor key hashing",
      "Introduce pluggable serializers",
      "Split parser into lexer and reader"
    ],
    size: { files: [8, 24], additions: [300, 1400] },
    signals: [
      ["DIFF_NO_TESTS", 0.95, [0.7, 1]],
      ["DESC_VERBOSE", 0.85, [0.6, 1]],
      ["COMMIT_VERBOSE", 0.75, [0.5, 1]],
      ["DIFF_HUGE_FIRST", 0.6, [0.5, 1]],
      ["DESC_NO_ISSUE", 0.6, [1, 1]],
      ["DESC_LLM_PHRASES", 0.45, [0.3, 0.8]],
      ["AGENT_TRACE", 0.25, [1, 1]]
    ],
    decided: 0.35,
    decisions: [["FALSE_POSITIVE", 1]]
  },
  borderline: {
    authors: BORDERLINE_AUTHORS,
    accountAgeDays: [40, 900],
    titles: [
      "Improve error handling across modules",
      "Refactor utilities for better maintainability",
      "Enhance performance of the parser",
      "Update documentation and examples",
      "Improve code readability"
    ],
    size: { files: [2, 10], additions: [40, 400] },
    signals: [
      ["DESC_LLM_PHRASES", 0.95, [0.5, 1]],
      ["DIFF_COMMENT_RATIO", 0.65, [0.5, 1]],
      ["DESC_NO_ISSUE", 0.75, [1, 1]],
      ["DESC_VERBOSE", 0.5, [0.5, 1]],
      ["COMMIT_VERBOSE", 0.35, [0.4, 1]],
      ["AUTHOR_NEW_ACCOUNT", 0.35, [0.2, 0.6]],
      ["LLM_DESC_MISMATCH", 0.35, [0.2, 0.55]],
      ["AGENT_TRACE", 0.3, [1, 1]]
    ],
    decided: 0.35,
    decisions: [["CONFIRMED_SLOP", 1]]
  },
  slop: {
    authors: SLOP_AUTHORS,
    accountAgeDays: [5, 60],
    titles: [
      "Fix critical security vulnerability in parser",
      "Comprehensive code quality improvements",
      "Enhance robustness and reliability",
      "Optimize performance across the codebase",
      "Add comprehensive documentation",
      "Fix memory leak in core module",
      "Improve type safety and error handling",
      "Update dependencies for security"
    ],
    size: { files: [1, 6], additions: [6, 120] },
    signals: [
      ["AUTHOR_NEW_ACCOUNT", 0.9, [0.6, 1]],
      ["AUTHOR_PR_BURST", 0.8, [0.6, 1]],
      ["AUTHOR_EMPTY_PROFILE", 0.8, [1, 1]],
      ["AUTHOR_LOW_MERGE_RATIO", 0.55, [0.5, 0.9]],
      ["DESC_LLM_PHRASES", 0.95, [0.7, 1]],
      ["DESC_NO_ISSUE", 0.85, [1, 1]],
      ["DESC_VERBOSE", 0.65, [0.5, 1]],
      ["DESC_EMOJI", 0.35, [0.4, 1]],
      ["COMMIT_VERBOSE", 0.4, [0.5, 1]],
      ["DIFF_COMMENT_RATIO", 0.55, [0.5, 1]],
      ["DIFF_TRIVIAL_DOCS", 0.3, [1, 1]],
      ["BRANCH_FROM_DEFAULT", 0.55, [1, 1]],
      ["LLM_DESC_MISMATCH", 0.5, [0.3, 0.9]],
      ["DIFF_NO_TESTS", 0.08, [0.5, 1]],
      ["PROMPT_INJECTION", 0.04, [1, 1]],
      ["DIFF_SENSITIVE_PATHS", 0.06, [0.5, 1]],
      ["AGENT_TRACE", 0.3, [1, 1]]
    ],
    decided: 0.85,
    decisions: [
      ["CONFIRMED_SLOP", 90],
      ["FALSE_POSITIVE", 10]
    ]
  }
}

function dayCount(rand, daysAgo) {
  const growth = 1 - daysAgo / (HISTORY_DAYS - 1)
  return 3 + Math.floor(rand() * (3 + 2 * growth))
}

function buildSignals(rand, profile, rulesByCode) {
  const signals = []
  for (const [code, probability, [min, max]] of profile.signals) {
    const rule = rulesByCode.get(code)
    if (!rule?.enabled || !chance(rand, probability)) {
      continue
    }
    const strength = clampStrength(between(rand, min, max))
    signals.push({
      ruleId: rule.id,
      code,
      category: rule.category,
      status: "TRIGGERED",
      strength,
      points: pointsFor(rule.weight, strength),
      evidence: rule.exampleEvidence
    })
  }
  return signals
}

function buildMetrics(rand, profile, signals, accountAgeDays) {
  const has = (code) => signals.some((signal) => signal.code === code)
  const filesChanged = int(rand, ...profile.size.files)
  const additions = int(rand, ...profile.size.additions)
  const deletions = int(rand, 0, Math.round(additions * 0.6))
  const testFiles = has("DIFF_NO_TESTS") || filesChanged < 2 ? 0 : int(rand, 0, 2)
  const docFiles = has("DIFF_TRIVIAL_DOCS") ? filesChanged : int(rand, 0, 1)
  const codeFiles = Math.max(0, filesChanged - testFiles - docFiles)
  const commentRatio = has("DIFF_COMMENT_RATIO")
    ? Math.round(between(rand, 0.45, 0.8) * 100) / 100
    : Math.round(between(rand, 0, 0.25) * 100) / 100
  const addedCommentLines = Math.round(additions * commentRatio)
  return {
    filesChanged,
    additions,
    deletions,
    codeFiles,
    testFiles,
    docFiles,
    sensitiveFiles: has("DIFF_SENSITIVE_PATHS") ? [".github/workflows/ci.yml"] : [],
    addedCodeLines: additions - addedCommentLines,
    addedCommentLines,
    commentRatio,
    onlyDocs: has("DIFF_TRIVIAL_DOCS"),
    accountAgeDays
  }
}

function llmOpinion(signals) {
  const mismatch = signals.find((signal) => signal.code === "LLM_DESC_MISMATCH")
  return {
    claimsMatchDiff: !mismatch,
    confidence: mismatch ? mismatch.strength : 0.8,
    reasons: [
      mismatch
        ? "Описание обещает больше, чем меняет дифф"
        : "Описание соответствует изменениям в диффе"
    ],
    model: "cached-opinions",
    provider: "cached",
    cached: true
  }
}

function createdAtFor(rand, day, now, indexToday) {
  const at = new Date(day.getTime() + int(rand, 7, 22) * HOUR_MS + int(rand, 0, 59) * MINUTE_MS)
  return at < now ? at : new Date(now.getTime() - (indexToday + 1) * 7 * MINUTE_MS)
}

function decisionFor(rand, profile, createdAt, now) {
  const decided = chance(rand, profile.decided)
  const decidedAt = new Date(createdAt.getTime() + int(rand, 1, 30) * HOUR_MS)
  const decision = weighted(rand, profile.decisions)
  if (!decided || decidedAt > now) {
    return { decision: "PENDING" }
  }
  return { decision, decidedAt }
}

export function buildDemoHistory({ repositories, rules, maintainerId, now = new Date() }) {
  const rand = mulberry32(HISTORY_SEED)
  const repositoryByName = new Map(
    repositories.map((repository) => [repository.fullName, repository])
  )
  const rulesByCode = new Map(rules.map((rule) => [rule.code, rule]))
  const hash = rulesHash(rules)
  const nextNumber = { ...FIRST_PR_NUMBER }
  const today = startOfDayUtc(now)
  const records = []
  for (let daysAgo = HISTORY_DAYS - 1; daysAgo >= 0; daysAgo -= 1) {
    const day = addDays(today, -daysAgo)
    const count = dayCount(rand, daysAgo)
    for (let index = 0; index < count; index += 1) {
      const fullName = weighted(rand, REPOSITORY_SHARES)
      const repository = repositoryByName.get(fullName)
      const profileName = weighted(rand, PROFILE_SHARES)
      const profile = PROFILES[profileName]
      const prNumber = nextNumber[fullName]
      nextNumber[fullName] += 1
      const createdAt = createdAtFor(rand, day, now, index)
      const durationMs = int(rand, 900, 3200)
      const signals = buildSignals(rand, profile, rulesByCode)
      const accountAgeDays = int(rand, ...profile.accountAgeDays)
      const metrics = buildMetrics(rand, profile, signals, accountAgeDays)
      const { score, categoryPoints } = computeScore(signals)
      const trigger = chance(rand, 0.7) ? "WEBHOOK" : "MANUAL"
      const fromDefault = signals.some((signal) => signal.code === "BRANCH_FROM_DEFAULT")
      const { decision, decidedAt } = decisionFor(rand, profile, createdAt, now)
      records.push({
        profile: profileName,
        data: {
          repositoryId: repository.id,
          createdById: trigger === "MANUAL" ? maintainerId : null,
          prNumber,
          prUrl: `https://github.com/${fullName}/pull/${prNumber}`,
          prKey: `${fullName}#${prNumber}`,
          title: pick(rand, profile.titles),
          authorLogin: pick(rand, profile.authors),
          headSha: hex(rand, 40),
          headRef: fromDefault
            ? "main"
            : `${pick(rand, ["fix", "feat", "docs", "chore"])}/pr-${prNumber}`,
          baseRef: repository.defaultBranch ?? "main",
          additions: metrics.additions,
          deletions: metrics.deletions,
          changedFiles: metrics.filesChanged,
          status: "DONE",
          stage: "DONE",
          trigger,
          score,
          verdict: finalizeVerdict(score, repository),
          categoryPoints,
          aiTraces: signals.some((signal) => signal.code === "AGENT_TRACE")
            ? [pick(rand, AGENT_TRACES)]
            : [],
          metrics,
          llmStatus: "DONE",
          llmOpinion: llmOpinion(signals),
          decision,
          decidedById: decidedAt ? maintainerId : null,
          decidedAt: decidedAt ?? null,
          engineVersion: ENGINE_VERSION,
          rulesHash: hash,
          durationMs,
          startedAt: createdAt,
          finishedAt: new Date(createdAt.getTime() + durationMs),
          createdAt,
          signals: signals.map(({ ruleId, status, strength, points, evidence }) => ({
            ruleId,
            status,
            strength,
            points,
            evidence
          }))
        }
      })
    }
  }
  return records
}

export async function seedDemoHistory(prisma, { users, now = new Date() }) {
  const repositories = await prisma.repository.findMany({
    where: { fullName: { in: REPOSITORY_SHARES.map(([fullName]) => fullName) } }
  })
  const rules = await prisma.rule.findMany()
  const records = buildDemoHistory({
    repositories,
    rules,
    maintainerId: users.maintainer.id,
    now
  })
  const headShas = records.map((record) => record.data.headSha)
  return prisma.$transaction(
    async (tx) => {
      const removed = await tx.analysis.deleteMany({
        where: { headSha: { in: headShas }, isReference: false }
      })
      for (const { data } of records) {
        const { signals, ...analysis } = data
        await tx.analysis.create({
          data: { ...analysis, signals: { createMany: { data: signals } } }
        })
      }
      return { created: records.length, replaced: removed.count }
    },
    { timeout: 120000 }
  )
}
