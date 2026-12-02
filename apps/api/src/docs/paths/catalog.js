import {
  analysisListItem,
  analysisReport,
  createTrustBody,
  idParam,
  overviewResponse,
  paginated,
  precisionResponse,
  ruleItem,
  statsQuery,
  tokenResponse,
  trustItem,
  trustQuery,
  updateRuleBody,
  updateTrustBody
} from "@prism/shared"
import { bearer, body, errors, json } from "../helpers.js"

const RULE_NOT_FOUND = "Правило не найдено (NOT_FOUND)"
const TRUST_NOT_FOUND = "Запись не найдена (NOT_FOUND)"

export function registerRulesPaths(registry) {
  registry.registerPath({
    method: "get",
    path: "/api/rules",
    tags: ["Правила"],
    summary: "Каталог правил",
    description:
      "Публичный: все 20 правил с весами, параметрами, описанием и советом, как избежать.",
    responses: { 200: json("Правила по категориям", ruleItem.array()) }
  })
  registry.registerPath({
    method: "get",
    path: "/api/rules/{id}",
    tags: ["Правила"],
    summary: "Правило",
    request: { params: idParam },
    responses: { 200: json("Правило", ruleItem), ...errors({ 400: null, 404: RULE_NOT_FOUND }) }
  })
  registry.registerPath({
    method: "patch",
    path: "/api/rules/{id}",
    tags: ["Правила"],
    summary: "Настроить правило (admin)",
    description:
      "Вес 0–30, включение и параметры. Параметры проверяются схемой конкретного правила, лишние ключи дают 400. Новые значения действуют на следующие анализы. Пишет запись аудита.",
    security: bearer,
    request: { params: idParam, ...body(updateRuleBody) },
    responses: {
      200: json("Обновлённое правило", ruleItem),
      ...errors({ 400: null, 401: null, 403: null, 404: RULE_NOT_FOUND })
    }
  })
}

export function registerTrustPaths(registry) {
  const common = { tags: ["Доверие"], security: bearer }
  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/trust",
    summary: "Списки доверия (admin)",
    request: { query: trustQuery },
    responses: {
      200: json("Страница записей", paginated(trustItem, "TrustListResponse")),
      ...errors({ 400: null, 401: null, 403: null })
    }
  })
  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/trust",
    summary: "Добавить автора в список (admin)",
    description:
      "VOUCHED убирает авторские сигналы, DENOUNCED даёт скор 100 с причиной. Действует на следующие анализы автора.",
    request: body(createTrustBody),
    responses: {
      201: json("Запись создана", trustItem),
      ...errors({ 400: null, 401: null, 403: null, 409: "Логин уже в списке (TRUST_EXISTS)" })
    }
  })
  registry.registerPath({
    ...common,
    method: "patch",
    path: "/api/trust/{id}",
    summary: "Изменить запись (admin)",
    request: { params: idParam, ...body(updateTrustBody) },
    responses: {
      200: json("Обновлённая запись", trustItem),
      ...errors({ 400: null, 401: null, 403: null, 404: TRUST_NOT_FOUND })
    }
  })
  registry.registerPath({
    ...common,
    method: "delete",
    path: "/api/trust/{id}",
    summary: "Удалить запись (admin)",
    request: { params: idParam },
    responses: {
      204: { description: "Удалено" },
      ...errors({ 400: null, 401: null, 403: null, 404: TRUST_NOT_FOUND })
    }
  })
}

export function registerStatsPaths(registry) {
  registry.registerPath({
    method: "get",
    path: "/api/stats/overview",
    tags: ["Статистика"],
    summary: "Сводка за период",
    description:
      "Завершённые анализы за days дней в области видимости пользователя: вердикты, решения, доля ложных срабатываний, медиана длительности, средние баллы категорий, топ сигналов, гистограмма скоров и прошлый период для сравнения.",
    security: bearer,
    request: { query: statsQuery },
    responses: { 200: json("Сводка", overviewResponse), ...errors({ 400: null, 401: null }) }
  })
  registry.registerPath({
    method: "get",
    path: "/api/stats/rules",
    tags: ["Статистика"],
    summary: "Точность правил (admin)",
    description:
      "precision = TP / (TP + FP) по решениям мейнтейнеров. enoughData — не меньше 10 решений, lowPrecision — точность ниже 0,6 при достаточных данных.",
    security: bearer,
    responses: {
      200: json("Точность по правилам", precisionResponse),
      ...errors({ 401: null, 403: null })
    }
  })
}

export function registerDemoPaths(registry) {
  registry.registerPath({
    method: "get",
    path: "/api/demo/analyses",
    tags: ["Демо"],
    summary: "Эталонные анализы",
    description: "Шесть эталонных PR из фикстур. Без авторизации.",
    responses: { 200: json("Эталоны", analysisListItem.array()) }
  })
  registry.registerPath({
    method: "get",
    path: "/api/demo/analyses/{id}",
    tags: ["Демо"],
    summary: "Эталонный отчёт",
    description: "Полный отчёт без данных о людях. Неэталонный анализ отдаёт 404.",
    request: { params: idParam },
    responses: {
      200: json("Отчёт", analysisReport),
      ...errors({ 400: null, 404: "Демо-отчёт не найден (NOT_FOUND)" })
    }
  })
  registry.registerPath({
    method: "post",
    path: "/api/auth/demo-login",
    tags: ["Демо"],
    summary: "Вход в демо-аккаунт",
    description:
      "Работает только при DEMO_MODE=true, иначе 404 FEATURE_DISABLED. Входит как maintainer@prism.local.",
    responses: {
      200: json("Токен демо-пользователя", tokenResponse),
      ...errors({ 404: "Демо-режим выключен (FEATURE_DISABLED)", 429: null })
    }
  })
}
