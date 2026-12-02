const TERMINAL_LLM = new Set(["DONE", "FAILED", "LIMITED", "DISABLED"])

export function statusForStage(stage) {
  if (stage === "QUEUED" || stage === "DONE" || stage === "FAILED") {
    return stage
  }
  return "RUNNING"
}

export function snapshotEvent(analysis) {
  return {
    type: "snapshot",
    data: {
      id: analysis.id,
      status: analysis.status,
      stage: analysis.stage,
      score: analysis.score,
      verdict: analysis.verdict,
      llmStatus: analysis.llmStatus
    },
    final: false
  }
}

export function finishEvents(analysis) {
  if (analysis.status === "FAILED") {
    return [
      {
        type: "failed",
        data: {
          id: analysis.id,
          errorCode: analysis.errorCode,
          errorMessage: analysis.errorMessage
        },
        final: true
      }
    ]
  }
  if (analysis.status !== "DONE") {
    return []
  }
  const totals = {
    score: analysis.score,
    verdict: analysis.verdict,
    categoryPoints: analysis.categoryPoints
  }
  const events = [{ type: "done", data: { id: analysis.id, ...totals }, final: false }]
  const llm = llmEvent(analysis)
  if (llm) {
    events.push(llm)
  }
  return events
}

export function llmEvent(analysis) {
  if (analysis.status !== "DONE" || !TERMINAL_LLM.has(analysis.llmStatus)) {
    return null
  }
  return {
    type: "llm",
    data: {
      id: analysis.id,
      llmStatus: analysis.llmStatus,
      score: analysis.score,
      verdict: analysis.verdict,
      categoryPoints: analysis.categoryPoints
    },
    final: true
  }
}

export function createdEvent(analysis) {
  return {
    id: analysis.id,
    prKey: analysis.prKey,
    title: analysis.title,
    repository: { id: analysis.repository.id, fullName: analysis.repository.fullName }
  }
}

export function updatedEvent(analysis) {
  return {
    id: analysis.id,
    status: analysis.status,
    score: analysis.score,
    verdict: analysis.verdict
  }
}
