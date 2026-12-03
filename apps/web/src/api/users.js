import { api } from "./client.js"

export function listUsers(filters = {}, options) {
  return api.get("/users", { ...options, query: filters })
}

export function updateProfile(body) {
  return api.patch("/users/me", body)
}

export function changeRole(id, role) {
  return api.patch(`/users/${id}/role`, { role })
}
