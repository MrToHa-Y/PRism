import { api } from "./client.js"

export function search(q, options) {
  return api.get("/search", { ...options, query: { q } })
}
