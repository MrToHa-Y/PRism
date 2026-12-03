export const ACTION_LABELS = {
  "analysis.decision": "принял решение по анализу",
  "analysis.delete": "удалил анализ",
  "analysis.rerun": "перезапустил анализ",
  "rule.update": "изменил правило",
  "trust.create": "добавил в список доверия",
  "trust.update": "изменил запись доверия",
  "trust.delete": "удалил запись доверия",
  "user.role_change": "сменил роль",
  "repository.create": "добавил репозиторий",
  "repository.update": "изменил репозиторий",
  "repository.delete": "отключил репозиторий",
  "github.installation": "установка GitHub App",
  "auth.logout_all": "вышел со всех устройств",
  "auth.password_change": "сменил пароль",
  "auth.token_reuse": "повторное использование refresh-токена",
  "system.retention": "очистка старых данных"
}

export const ACTION_GROUPS = [
  { value: "", label: "Все действия" },
  { value: "analysis.decision", label: "Решения" },
  { value: "rule.update", label: "Правила" },
  { value: "trust.create", label: "Доверие: добавление" },
  { value: "trust.update", label: "Доверие: изменение" },
  { value: "trust.delete", label: "Доверие: удаление" },
  { value: "user.role_change", label: "Роли" },
  { value: "repository.create", label: "Репозитории: добавление" },
  { value: "repository.update", label: "Репозитории: изменение" },
  { value: "repository.delete", label: "Репозитории: отключение" },
  { value: "analysis.delete", label: "Удаление анализов" },
  { value: "analysis.rerun", label: "Перезапуски" },
  { value: "auth.password_change", label: "Вход: смена пароля" },
  { value: "auth.logout_all", label: "Вход: выход везде" },
  { value: "auth.token_reuse", label: "Вход: повтор токена" },
  { value: "github.installation", label: "GitHub App" },
  { value: "system.retention", label: "Ретеншн" }
]

export const ENTITY_OPTIONS = [
  { value: "", label: "Все объекты" },
  { value: "Analysis", label: "Анализ" },
  { value: "Rule", label: "Правило" },
  { value: "TrustEntry", label: "Доверие" },
  { value: "User", label: "Пользователь" },
  { value: "Repository", label: "Репозиторий" },
  { value: "System", label: "Система" }
]

function short(value) {
  if (value === null || value === undefined) {
    return "—"
  }
  if (typeof value === "object") {
    return JSON.stringify(value)
  }
  const text = String(value)
  return text.length > 60 ? `${text.slice(0, 57)}…` : text
}

export function auditDiff(before, after) {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])
  return [...keys]
    .filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .map((key) => ({ key, before: short(before?.[key]), after: short(after?.[key]) }))
}

export function auditSubject(item) {
  const after = item.after ?? {}
  const before = item.before ?? {}
  return (
    after.code ??
    before.code ??
    after.login ??
    before.login ??
    after.fullName ??
    before.fullName ??
    after.prKey ??
    before.prKey ??
    `${item.entity} #${item.entityId}`
  )
}

export function auditSummary(item) {
  const diff = auditDiff(item.before, item.after)
  if (diff.length === 1) {
    return `${diff[0].key}: ${diff[0].before} → ${diff[0].after}`
  }
  return null
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function auditCsv(items = []) {
  const header = [
    "id",
    "createdAt",
    "actor",
    "action",
    "entity",
    "entityId",
    "before",
    "after",
    "requestId"
  ]
  const rows = items.map((item) => [
    item.id,
    item.createdAt,
    item.actor?.email ?? "system",
    item.action,
    item.entity,
    item.entityId,
    item.before ? JSON.stringify(item.before) : "",
    item.after ? JSON.stringify(item.after) : "",
    item.requestId ?? ""
  ])
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n")
}

export function groupByDay(items = []) {
  const groups = new Map()
  for (const item of items) {
    const day = item.createdAt.slice(0, 10)
    if (!groups.has(day)) {
      groups.set(day, [])
    }
    groups.get(day).push(item)
  }
  return [...groups.entries()].map(([day, list]) => ({ day, items: list }))
}
