import { api } from "./client.js"

export function listTrust(filters = {}, options) {
  return api.get("/trust", { ...options, query: filters })
}

export function createTrust(body) {
  return api.post("/trust", body)
}

export function updateTrust(id, body) {
  return api.patch(`/trust/${id}`, body)
}

export function deleteTrust(id) {
  return api.delete(`/trust/${id}`)
}
