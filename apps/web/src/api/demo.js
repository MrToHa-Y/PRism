import { api } from "./client.js"

export function listDemoAnalyses(options) {
  return api.get("/demo/analyses", { ...options, auth: false })
}

export function getDemoAnalysis(id, options) {
  return api.get(`/demo/analyses/${id}`, { ...options, auth: false })
}
