import { api, apiUrl } from "./client.js"

export function listAnalyses(filters = {}, options) {
  return api.get("/analyses", { ...options, query: filters })
}

export function getAnalysis(id, options) {
  return api.get(`/analyses/${id}`, options)
}

export function createAnalysis(body) {
  return api.post("/analyses", body)
}

export function decideAnalysis(id, body) {
  return api.patch(`/analyses/${id}`, body)
}

export function deleteAnalysis(id) {
  return api.delete(`/analyses/${id}`)
}

export function rerunAnalysis(id) {
  return api.post(`/analyses/${id}/rerun`)
}

export function getHistory(id, options) {
  return api.get(`/analyses/${id}/history`, options)
}

export function getComment(id, tone, options) {
  return api.get(`/analyses/${id}/comment`, { ...options, query: { tone } })
}

export function createStreamTicket(id) {
  return api.post(`/analyses/${id}/stream-ticket`)
}

export function createInboxTicket() {
  return api.post("/analyses/stream-ticket")
}

export function analysisEventsUrl(id, ticket) {
  return apiUrl(`/analyses/${id}/events`, { ticket })
}

export function inboxEventsUrl(ticket) {
  return apiUrl("/analyses/events", { ticket })
}
