const entries = new Map()
const pending = new Map()

export const TTL = {
  user: 24 * 60 * 60,
  repos: 24 * 60 * 60,
  prs: 24 * 60 * 60,
  recent: 10 * 60
}

export async function cached(key, ttlSeconds, loader) {
  const entry = entries.get(key)
  if (entry && entry.expiresAt > Date.now()) {
    return structuredClone(entry.value)
  }
  if (pending.has(key)) {
    return structuredClone(await pending.get(key))
  }
  const promise = Promise.resolve().then(loader)
  pending.set(key, promise)
  try {
    const value = await promise
    entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 })
    return structuredClone(value)
  } finally {
    pending.delete(key)
  }
}

export function clearCache() {
  entries.clear()
  pending.clear()
}
