function rule(id, code, category, weight, name) {
  return {
    id,
    code,
    category,
    weight,
    name,
    description: `Описание правила ${code}`,
    howToAvoid: `Совет для ${code}`
  }
}

export const REPORT = {
  id: 7,
  repositoryId: 1,
  prNumber: 427,
  prUrl: "https://github.com/openfield/tinyparse/pull/427",
  prKey: "openfield/tinyparse#427",
  title: "Fix critical memory leak in parser module",
  authorLogin: "code-helper-2026",
  headSha: "2d482763af30ef4fcdfd27052a48260d4819d7e5",
  headRef: "main",
  baseRef: "main",
  additions: 48,
  deletions: 6,
  changedFiles: 3,
  status: "DONE",
  stage: "DONE",
  trigger: "MANUAL",
  score: 78,
  verdict: "SLOP",
  decision: "PENDING",
  decisionNotes: null,
  categoryPoints: {
    author: 30,
    description: 23,
    commits: 5,
    diff: 10,
    branch: 5,
    traces: 0,
    llm: 5
  },
  aiTraces: [],
  llmStatus: "DONE",
  llmOpinion: {
    claimsMatchDiff: false,
    confidence: 0.33,
    reasons: ["Описание обещает исправление утечки памяти, но дифф меняет только комментарии"],
    model: "gemini-flash",
    cached: false
  },
  durationMs: 85,
  engineVersion: "1.0.0",
  rulesHash: "e083aa",
  createdAt: "2026-12-02T20:02:00.000Z",
  repository: { id: 1, fullName: "openfield/tinyparse", reviewThreshold: 30, slopThreshold: 60 },
  signals: [
    {
      id: 1,
      status: "TRIGGERED",
      strength: 0.9,
      points: 17,
      evidence: "17 PR в 14 репозиториях за сутки (порог 10)",
      rule: rule(2, "AUTHOR_PR_BURST", "author", 20, "Всплеск PR")
    },
    {
      id: 2,
      status: "TRIGGERED",
      strength: 1,
      points: 10,
      evidence: "Найдено 15 характерных фраз: “This PR introduces”",
      rule: rule(5, "DESC_LLM_PHRASES", "description", 10, "Шаблонные фразы LLM")
    },
    {
      id: 3,
      status: "TRIGGERED",
      strength: 0.33,
      points: 5,
      evidence: "Описание не совпадает с диффом",
      rule: rule(20, "LLM_DESC_MISMATCH", "llm", 15, "Описание не совпадает с диффом")
    }
  ],
  notTriggered: [rule(9, "TRACES_TOOL_MARKER", "traces", 25, "Маркер инструмента")]
}

export const CONTRIBUTOR = {
  login: "code-helper-2026",
  avatarUrl: null,
  accountAgeDays: 14,
  stats: { analyses: 12, avgScore: 69.2, confirmedSlop: 9, decided: 10 },
  trust: null
}

export function listPage(rows, meta = {}) {
  return { data: rows, meta: { page: 1, limit: 25, total: rows.length, ...meta } }
}
