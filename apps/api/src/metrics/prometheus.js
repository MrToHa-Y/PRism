import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "prom-client"
import { flags } from "../config/flags.js"
import { logger } from "../config/logger.js"
import { QUEUE_STATES, getQueueCounts, isQueueAvailable } from "../queue/queues.js"
import { notFound } from "../utils/HttpError.js"

const QUEUE_TIMEOUT_MS = 2000
const UNMATCHED_ROUTE = "unmatched"

export const registry = new Registry()
collectDefaultMetrics({ register: registry })

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export const metrics = {
  httpDuration: new Histogram({
    name: "http_request_duration_seconds",
    help: "Длительность HTTP-запросов к API",
    labelNames: ["method", "route", "status"],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registry]
  }),
  analysesTotal: new Counter({
    name: "prism_analyses_total",
    help: "Завершённые анализы по вердикту и источнику",
    labelNames: ["verdict", "trigger"],
    registers: [registry]
  }),
  analysisDuration: new Histogram({
    name: "prism_analysis_duration_seconds",
    help: "Длительность анализа от старта до DONE",
    labelNames: ["trigger"],
    buckets: [0.25, 0.5, 1, 2, 3, 5, 10, 20, 30, 60],
    registers: [registry]
  }),
  queueJobs: new Gauge({
    name: "prism_queue_jobs",
    help: "Задачи в очередях BullMQ по состоянию",
    labelNames: ["queue", "state"],
    registers: [registry],
    async collect() {
      this.reset()
      if (!flags.queue || !isQueueAvailable()) {
        return
      }
      try {
        const queues = await withTimeout(getQueueCounts(), QUEUE_TIMEOUT_MS)
        for (const [queue, counts] of Object.entries(queues)) {
          for (const state of QUEUE_STATES) {
            this.set({ queue, state }, counts[state] ?? 0)
          }
        }
      } catch (error) {
        logger.warn({ err: error.message }, "Не удалось собрать длины очередей для метрик")
      }
    }
  }),
  githubErrors: new Counter({
    name: "prism_github_errors_total",
    help: "Ошибки обращения к GitHub",
    labelNames: ["kind"],
    registers: [registry]
  }),
  llmRequests: new Counter({
    name: "prism_llm_requests_total",
    help: "Итоги второго мнения LLM",
    labelNames: ["status"],
    registers: [registry]
  }),
  webhooks: new Counter({
    name: "prism_webhooks_total",
    help: "Доставки вебхуков GitHub по результату",
    labelNames: ["result"],
    registers: [registry]
  })
}

export function routeLabel(req) {
  if (!req.route) {
    return UNMATCHED_ROUTE
  }
  return `${req.baseUrl}${req.route.path}`
}

export function httpMetrics(req, res, next) {
  const end = metrics.httpDuration.startTimer()
  res.on("finish", () => {
    end({ method: req.method, route: routeLabel(req), status: String(res.statusCode) })
  })
  next()
}

const GITHUB_ERROR_KINDS = {
  GITHUB_RATE_LIMITED: "rate_limited",
  GITHUB_UNAVAILABLE: "unavailable"
}

export function recordGithubError(error) {
  const kind = error?.status === 404 ? "not_found" : GITHUB_ERROR_KINDS[error?.code]
  if (kind) {
    metrics.githubErrors.inc({ kind })
  }
}

export function recordAnalysisFinished(analysis) {
  if (!analysis || analysis.status !== "DONE" || !analysis.verdict) {
    return
  }
  metrics.analysesTotal.inc({ verdict: analysis.verdict, trigger: analysis.trigger })
  if (Number.isFinite(analysis.durationMs)) {
    metrics.analysisDuration.observe({ trigger: analysis.trigger }, analysis.durationMs / 1000)
  }
}

export function llmMetricStatus(analysis) {
  switch (analysis?.llmStatus) {
    case "DONE":
      return analysis.llmOpinion?.cached ? "cached" : "done"
    case "FAILED":
      return "failed"
    case "LIMITED":
      return "limited"
    default:
      return null
  }
}

export function recordLlmFinished(analysis) {
  const status = llmMetricStatus(analysis)
  if (status) {
    metrics.llmRequests.inc({ status })
  }
}

export function recordWebhook(result) {
  if (result) {
    metrics.webhooks.inc({ result })
  }
}

export async function metricsHandler(_req, res) {
  if (!flags.metrics) {
    throw notFound("NOT_FOUND", "Метрики выключены")
  }
  res.set("Content-Type", registry.contentType)
  res.end(await registry.metrics())
}

export function resetMetrics() {
  registry.resetMetrics()
}
