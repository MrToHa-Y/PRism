import { api } from "./client.js"

export function listAudit(filters = {}, options) {
  return api.get("/audit", { ...options, query: filters })
}
