import { api } from "./client.js"

export function getOverview(params = {}, options) {
  return api.get("/stats/overview", { ...options, query: params })
}

export function getTrends(params = {}, options) {
  return api.get("/stats/trends", { ...options, query: params })
}

export function getRulesPrecision(options) {
  return api.get("/stats/rules", options)
}
