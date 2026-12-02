import {
  analysisHistoryItem,
  analysisListItem,
  analysisReport,
  commentQuery,
  commentResponse,
  createAnalysisBody,
  decisionBody,
  idParam,
  listAnalysesQuery,
  paginated
} from "@prism/shared"
import { bearer, body, errors, json } from "../helpers.js"

const ITEM = "/api/analyses/{id}"
const NOT_FOUND = "Анализ не найден (NOT_FOUND)"
const NOT_READY = "Анализ ещё не завершён (ANALYSIS_NOT_READY)"
const common = { tags: ["Анализы"], security: bearer }
const itemErrors = (extra = {}) => errors({ 400: null, 401: null, 403: null, 404: NOT_FOUND, ...extra })

export function registerAnalysesPaths(registry) {
  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/analyses",
    summary: "Список анализов",
    description:
      "USER видит анализы, которые создал сам, и анализы своих репозиториев; ADMIN — все. Фильтры: verdict (через запятую), repositoryId, author, minScore и maxScore, decision, status, trigger, q (заголовок и prKey), from и to. Сортировка sort=createdAt|score, order=asc|desc.",
    request: { query: listAnalysesQuery },
    responses: {
      200: json("Страница анализов", paginated(analysisListItem, "AnalysesListResponse")),
      ...errors({ 400: null, 401: null })
    }
  })
  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/analyses",
    summary: "Проанализировать PR",
    description:
      "Принимает ссылку на PR, хвост вроде /files отбрасывается. Если репозитория нет в PRism, он создаётся. В M1 анализ выполняется синхронно, ответ содержит готовый отчёт. Лимит: 30 анализов в час на пользователя.",
    request: body(createAnalysisBody),
    responses: {
      201: json("Анализ выполнен, полный отчёт", analysisReport),
      ...errors({
        400: null,
        401: null,
        404: "PR или репозиторий не найден на GitHub (PR_NOT_FOUND, REPOSITORY_NOT_FOUND)",
        409: "Этот коммит PR уже проанализирован (ANALYSIS_EXISTS, в details есть analysisId)",
        429: null
      })
    }
  })
  registry.registerPath({
    ...common,
    method: "get",
    path: ITEM,
    summary: "Отчёт анализа",
    description:
      "Скор, вердикт, баллы по категориям, сработавшие сигналы с правилами по убыванию баллов, несработавшие правила, метрики диффа, следы агентов и мнение LLM.",
    request: { params: idParam },
    responses: { 200: json("Полный отчёт", analysisReport), ...itemErrors() }
  })
  registry.registerPath({
    ...common,
    method: "patch",
    path: ITEM,
    summary: "Решение мейнтейнера",
    description: "Записывает решение, заметку, автора и время решения. Пишет запись аудита.",
    request: { params: idParam, ...body(decisionBody) },
    responses: { 200: json("Обновлённый отчёт", analysisReport), ...itemErrors({ 409: NOT_READY }) }
  })
  registry.registerPath({
    ...common,
    method: "delete",
    path: ITEM,
    summary: "Удалить анализ",
    description: "Сигналы удаляются каскадно. Пишет запись аудита.",
    request: { params: idParam },
    responses: { 204: { description: "Удалено" }, ...itemErrors() }
  })
  registry.registerPath({
    ...common,
    method: "post",
    path: `${ITEM}/rerun`,
    summary: "Перезапустить анализ",
    description:
      "Пересчитывает тот же коммит на текущих весах и параметрах правил. В M1 выполняется синхронно, ответ 202 содержит готовый отчёт.",
    request: { params: idParam },
    responses: {
      202: json("Пересчитанный отчёт", analysisReport),
      ...itemErrors({ 409: "Анализ уже выполняется (CONFLICT)" })
    }
  })
  registry.registerPath({
    ...common,
    method: "get",
    path: `${ITEM}/history`,
    summary: "История PR по коммитам",
    description: "Все анализы того же PR (prKey) в области видимости пользователя по возрастанию даты.",
    request: { params: idParam },
    responses: { 200: json("Точки истории", analysisHistoryItem.array()), ...itemErrors() }
  })
  registry.registerPath({
    ...common,
    method: "get",
    path: `${ITEM}/comment`,
    summary: "Черновик вежливого комментария",
    description:
      "Markdown для автора PR: советы из howToAvoid сработавших правил, без правил об авторе и следов ИИ. Тон short — 2 пункта, neutral — 4, detailed — все с доказательствами.",
    request: { params: idParam, query: commentQuery },
    responses: { 200: json("Текст комментария", commentResponse), ...itemErrors({ 409: NOT_READY }) }
  })
}
