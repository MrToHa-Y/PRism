import {
  AGENT_BOTS,
  AGENT_BRANCH_PREFIXES,
  AGENT_NAMES,
  AGENT_SIGNATURES
} from "./dictionaries/agent-signatures.js"

const MAX_BRANCH_LENGTH = 60

const AGENT_NAME_PATTERNS = AGENT_NAMES.map((name) => ({
  name,
  pattern: new RegExp(`\\b${name}\\b`, "i")
}))

function agentName(text) {
  return AGENT_NAME_PATTERNS.find(({ pattern }) => pattern.test(text))?.name ?? null
}

function branchLabel(headRef) {
  const ref =
    headRef.length > MAX_BRANCH_LENGTH ? `${headRef.slice(0, MAX_BRANCH_LENGTH)}…` : headRef
  return `Ветка ${ref}`
}

export function detectAgentTraces({ commits = [], body = "", headRef = null } = {}) {
  const traces = new Set()
  for (const commit of commits) {
    for (const coAuthor of commit.coAuthors ?? []) {
      const name = agentName(`${coAuthor.name} ${coAuthor.email}`)
      if (name) {
        traces.add(`Co-Authored-By: ${name}`)
      }
    }
    const login = commit.authorLogin?.toLowerCase()
    if (login && AGENT_BOTS.includes(login)) {
      traces.add(`Коммиты от ${login}`)
    }
  }
  const texts = [body ?? "", ...commits.map((commit) => commit.message ?? "")]
  for (const { pattern, label } of AGENT_SIGNATURES) {
    if (texts.some((text) => pattern.test(text))) {
      traces.add(label)
    }
  }
  const ref = headRef?.toLowerCase()
  if (ref && AGENT_BRANCH_PREFIXES.some((prefix) => ref.startsWith(prefix))) {
    traces.add(branchLabel(headRef))
  }
  return [...traces]
}

export function tracesFromContext(ctx) {
  return detectAgentTraces({ commits: ctx.commits, body: ctx.pr.body, headRef: ctx.pr.headRef })
}
