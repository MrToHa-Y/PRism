import {
  asyncAccepted,
  analysisHistoryItem,
  analysisListItem,
  analysisReport,
  commentQuery,
  commentResponse,
  createAnalysisBody,
  decisionBody,
  idParam,
  listAnalysesQuery,
  paginated,
  streamQuery,
  streamTicketResponse,
  z
} from "@prism/shared"
import { bearer, body, errors, json } from "../helpers.js"

const ITEM = "/api/analyses/{id}"
const NOT_FOUND = "Анализ не найден (NOT_FOUND)"
const NOT_READY = "Анализ ещё не завершён (ANALYSIS_NOT_READY)"
const common = { tags: ["Анализы"], security: bearer }
const itemErrors = (extra = {}) =>
  errors({ 400: null, 401: null, 403: null, 404: NOT_FOUND, ...extra })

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
      "Принимает ссылку на PR, хвост вроде /files отбрасывается. Если репозитория нет в PRism, он создаётся. С очередью (QUEUE_ENABLED=true) ответ приходит сразу со статусом QUEUED, дальше статус идёт по SSE (stream-ticket и events); без очереди анализ выполняется синхронно, ответ содержит готовый отчёт со статусом DONE. Лимит: 30 анализов в час на пользователя.",
    request: body(createAnalysisBody),
    responses: {
      201: json("Анализ создан: QUEUED с очередью или DONE без неё", analysisReport),
      ...errors({
        400: null,
        401: null,
        404: "PR или репозиторий не найден на GitHub (PR_NOT_FOUND, REPOSITORY_NOT_FOUND)",
        409: "Этот коммит PR уже проанализирован (ANALYSIS_EXISTS, в details есть analysisId)",
        429: null,
        502: "GitHub недоступен (GITHUB_UNAVAILABLE)",
        503: "Очередь включена, но Redis недоступен (QUEUE_UNAVAILABLE)"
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
      "Пересчитывает тот же коммит на текущих весах и параметрах правил. С очередью (QUEUE_ENABLED=true) ставит задачу и сразу отвечает 202 { id, status: QUEUED }; без очереди выполняется синхронно, и 202 содержит готовый отчёт.",
    request: { params: idParam },
    responses: {
      202: json(
        "Задача в очереди или пересчитанный отчёт",
        z.union([asyncAccepted, analysisReport])
      ),
      ...itemErrors({
        409: "Анализ уже выполняется (CONFLICT)",
        503: "Очередь включена, но Redis недоступен (QUEUE_UNAVAILABLE)"
      })
    }
  })
  registry.registerPath({
    ...common,
    method: "get",
    path: `${ITEM}/history`,
    summary: "История PR по коммитам",
    description:
      "Все анализы того же PR (prKey) в области видимости пользователя по возрастанию даты.",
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
    responses: {
      200: json("Текст комментария", commentResponse),
      ...itemErrors({ 409: NOT_READY })
    }
  })
}

const STREAM = { tags: ["Живой статус"] }
const FLAG_OFF = "Очередь выключена (FEATURE_DISABLED) или анализ не найден (NOT_FOUND)"
const TICKET_ERROR =
  "Билет отсутствует, истёк, уже использован или выдан на другой поток (UNAUTHORIZED)"
const sse = (description) => ({
  description,
  content: { "text/event-stream": { schema: z.string() } }
})

export function registerStreamPaths(registry) {
  registry.registerPath({
    ...STREAM,
    security: bearer,
    method: "post",
    path: "/api/analyses/stream-ticket",
    summary: "Билет на поток входящих",
    description:
      "Выдаёт одноразовый билет на 30 секунд для GET /api/analyses/events. EventSource не умеет передавать заголовок Authorization, поэтому JWT меняется на короткий билет, который можно положить в адрес. Работает только с очередью.",
    responses: {
      201: json("Билет", streamTicketResponse),
      ...errors({ 401: null, 404: "Очередь выключена (FEATURE_DISABLED)" })
    }
  })
  registry.registerPath({
    ...STREAM,
    method: "get",
    path: "/api/analyses/events",
    summary: "Поток входящих (SSE)",
    description:
      "Server-Sent Events для списка анализов пользователя. События: analysis.created { id, prKey, title, repository } и analysis.updated { id, status, score, verdict }. Раз в 15 секунд приходит комментарий : ping. Поток не закрывается сервером.",
    request: { query: streamQuery },
    responses: {
      200: sse("Поток событий"),
      ...errors({ 400: null, 401: TICKET_ERROR, 404: "Очередь выключена (FEATURE_DISABLED)" })
    }
  })
  registry.registerPath({
    ...STREAM,
    security: bearer,
    method: "post",
    path: `${ITEM}/stream-ticket`,
    summary: "Билет на поток анализа",
    description:
      "Выдаёт одноразовый билет на 30 секунд для GET /api/analyses/{id}/events. Право на анализ проверяется здесь, при выдаче: владелец, владелец репозитория или ADMIN.",
    request: { params: idParam },
    responses: {
      201: json("Билет", streamTicketResponse),
      ...errors({ 400: null, 401: null, 403: null, 404: FLAG_OFF })
    }
  })
  registry.registerPath({
    ...STREAM,
    method: "get",
    path: `${ITEM}/events`,
    summary: "Живой статус анализа (SSE)",
    description:
      "Первым приходит snapshot { id, status, stage, score, verdict, llmStatus }, затем status { id, status, stage } на каждой стадии, done { id, score, verdict, categoryPoints } и llm { id, llmStatus, score, verdict, categoryPoints } либо failed { id, errorCode, errorMessage }. После llm или failed сервер закрывает поток. Если анализ уже завершён, поток отдаёт snapshot и итоговые события и сразу закрывается.",
    request: { params: idParam, query: streamQuery },
    responses: {
      200: sse("Поток событий"),
      ...errors({ 400: null, 401: TICKET_ERROR, 404: FLAG_OFF })
    }
  })
}
