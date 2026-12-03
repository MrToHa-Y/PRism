import { api } from "./client.js"

export function getConfig(options) {
  return api.get("/config", { ...options, auth: false })
}

export function getHealth(options) {
  return api.get("/health", { ...options, auth: false })
}

export function getSystemStatus(options) {
  return api.get("/system/status", options)
}
