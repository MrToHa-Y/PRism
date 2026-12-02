export function getRedis() {
  return null
}

export async function redisHealthy() {
  const redis = getRedis()
  if (!redis) {
    return false
  }
  try {
    return (await redis.ping()) === "PONG"
  } catch {
    return false
  }
}
