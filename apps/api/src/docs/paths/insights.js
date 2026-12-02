import {
  auditItem,
  auditQuery,
  contributorResponse,
  loginParam,
  paginated,
  searchQuery,
  searchResponse,
  simulateBody,
  simulationResult,
  statsQuery,
  systemStatusResponse,
  trendsResponse
} from "@prism/shared"
import { bearer, body, errors, json } from "../helpers.js"

export function registerInsightsPaths(registry) {
  registry.registerPath({
    method: "post",
    path: "/api/rules/simulate",
    tags: ["Правила"],
    summary: "Симулятор «что если» (admin)",
    description:
      "Пересчитывает скоры последних limit завершённых анализов за days дней на новых весах по сохранённой силе сигналов, без запросов к GitHub. Ничего не сохраняет: применение — обычными PATCH /rules/:id. До и после считаются одной формулой, поэтому без изменений весов changed = 0.",
    security: bearer,
    request: body(simulateBody),
    responses: {
      200: json("Распределения до и после и самые большие изменения", simulationResult),
      ...errors({ 400: null, 401: null, 403: null })
    }
  })
  registry.registerPath({
    method: "get",
    path: "/api/stats/trends",
    tags: ["Статистика"],
    summary: "Вердикты по дням",
    description:
      "Завершённые анализы в области видимости, сгруппированные по дню (UTC). Дни без анализов возвращаются нулями. Кэш 60 секунд, сбрасывается при каждом завершённом анализе и решении.",
    security: bearer,
    request: { query: statsQuery },
    responses: {
      200: json("По дню на строку", trendsResponse),
      ...errors({ 400: null, 401: null })
    }
  })
  registry.registerPath({
    method: "get",
    path: "/api/contributors/{login}",
    tags: ["Статистика"],
    summary: "Профиль автора PR",
    description:
      "Анализы автора в области видимости (логин без учёта регистра): итоги, вердикты, решения, возраст аккаунта из последнего анализа, запись доверия и 50 последних анализов.",
    security: bearer,
    request: { params: loginParam },
    responses: {
      200: json("Профиль", contributorResponse),
      ...errors({ 401: null, 404: "Анализов этого автора нет (NOT_FOUND)" })
    }
  })
  registry.registerPath({
    method: "get",
    path: "/api/search",
    tags: ["Статистика"],
    summary: "Поиск для командной палитры",
    description:
      "До 5 анализов (по заголовку и prKey), 5 авторов и 5 правил (по коду и названию). Учитывает область видимости.",
    security: bearer,
    request: { query: searchQuery },
    responses: { 200: json("Результаты", searchResponse), ...errors({ 400: null, 401: null }) }
  })
  registry.registerPath({
    method: "get",
    path: "/api/audit",
    tags: ["Аудит"],
    summary: "Журнал аудита (admin)",
    description:
      "Записи новые сверху. Фильтры: actorId, action, entity, from, to. before и after содержат только изменённые поля; пароли и токены не пишутся.",
    security: bearer,
    request: { query: auditQuery },
    responses: {
      200: json("Страница записей", paginated(auditItem, "AuditListResponse")),
      ...errors({ 400: null, 401: null, 403: null })
    }
  })
  registry.registerPath({
    method: "get",
    path: "/api/system/status",
    tags: ["Система"],
    summary: "Состояние системы (admin)",
    description:
      "Версии, аптайм, флаги, БД и Redis, длины очередей, упавшие задачи за час, последние 50 вебхуков, последний известный лимит GitHub этого процесса и расход дневного бюджета LLM.",
    security: bearer,
    responses: {
      200: json("Состояние", systemStatusResponse),
      ...errors({ 401: null, 403: null })
    }
  })
  registry.registerPath({
    method: "get",
    path: "/metrics",
    tags: ["Система"],
    summary: "Метрики Prometheus",
    description:
      "Текстовый формат Prometheus, без префикса /api. Только для внутренней сети: снаружи путь закрывает обратный прокси. При METRICS_ENABLED=false — 404.",
    responses: {
      200: {
        description: "Метрики",
        content: { "text/plain": { schema: { type: "string" } } }
      },
      ...errors({ 404: "Метрики выключены (NOT_FOUND)" })
    }
  })
}
