import { api } from "./client.js"

export function getContributor(login, options) {
  return api.get(`/contributors/${encodeURIComponent(login)}`, options)
}
