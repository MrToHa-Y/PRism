const VERDICTS = {
  CLEAN: {
    label: "CLEAN",
    title: "Чистый",
    description: "Свет прошёл почти неразложенным",
    className: "clean"
  },
  REVIEW: {
    label: "REVIEW",
    title: "Нужен взгляд",
    description: "Свет слегка окрасился — нужен взгляд человека",
    className: "review"
  },
  SLOP: {
    label: "SLOP",
    title: "Распался на спектр",
    description: "Свет распался на спектр",
    className: "slop"
  }
}

const DECISIONS = {
  PENDING: { label: "Ждёт решения", className: "pending" },
  CONFIRMED_SLOP: { label: "Подтверждено", className: "confirmed" },
  FALSE_POSITIVE: { label: "Ложное срабатывание", className: "falsePositive" },
  ACCEPTED: { label: "Принят", className: "accepted" }
}

const STATUSES = {
  QUEUED: { label: "В очереди" },
  RUNNING: { label: "Анализируется" },
  DONE: { label: "Готово" },
  FAILED: { label: "Не удался" }
}

export function verdictMeta(verdict) {
  return VERDICTS[verdict] ?? null
}

export function decisionMeta(decision) {
  return DECISIONS[decision] ?? DECISIONS.PENDING
}

export function statusMeta(status) {
  return STATUSES[status] ?? { label: status }
}
