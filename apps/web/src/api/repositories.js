import { api } from "./client.js"

export function listRepositories(filters = {}, options) {
  return api.get("/repositories", { ...options, query: filters })
}

export function getRepository(id, options) {
  return api.get(`/repositories/${id}`, options)
}

export function createRepository(body) {
  return api.post("/repositories", body)
}

export function updateRepository(id, body) {
  return api.patch(`/repositories/${id}`, body)
}

export function deleteRepository(id) {
  return api.delete(`/repositories/${id}`)
}

export function getInstallUrl() {
  return api.get("/github/install-url")
}
