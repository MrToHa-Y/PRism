import { api } from "./client.js"

export function listRules(params = {}, options) {
  return api.get("/rules", { ...options, query: params, auth: params.includeDisabled === true })
}

export function getRule(id, options) {
  return api.get(`/rules/${id}`, { ...options, auth: false })
}

export function updateRule(id, body) {
  return api.patch(`/rules/${id}`, body)
}

export function simulateRules(body, options) {
  return api.post("/rules/simulate", body, options)
}
