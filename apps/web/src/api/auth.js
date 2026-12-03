import { api, apiFetch, refreshSession } from "./client.js"

export function register(body) {
  return api.post("/auth/register", body, { auth: false })
}

export function login(body) {
  return api.post("/auth/login", body, { auth: false })
}

export function demoLogin() {
  return api.post("/auth/demo-login", undefined, { auth: false })
}

export function me() {
  return api.get("/auth/me")
}

export function refresh() {
  return refreshSession()
}

export function logout() {
  return apiFetch("/auth/logout", { method: "POST", auth: false })
}

export function logoutAll() {
  return api.post("/auth/logout-all")
}

export function listSessions() {
  return api.get("/auth/sessions")
}

export function revokeSession(familyId) {
  return api.delete(`/auth/sessions/${encodeURIComponent(familyId)}`)
}

export function changePassword(body) {
  return api.patch("/auth/password", body)
}
