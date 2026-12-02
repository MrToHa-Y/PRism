import { EventEmitter } from "node:events"

export const hub = new EventEmitter()
hub.setMaxListeners(0)

export const analysisChannel = (analysisId) => `analysis:${analysisId}`
export const userChannel = (userId) => `user:${userId}`

export function publishAnalysisEvent(analysisId, type, data, { final = false } = {}) {
  hub.emit(analysisChannel(analysisId), { type, data, final })
}

export function publishUserEvent(userIds, type, data) {
  for (const userId of new Set(userIds)) {
    hub.emit(userChannel(userId), { type, data, final: false })
  }
}

export function subscribe(channel, handler) {
  hub.on(channel, handler)
  return () => hub.off(channel, handler)
}
