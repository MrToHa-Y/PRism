import { PrismaClient } from "@prisma/client"

const SLOW_QUERY_MS = 200
const isDevelopment = (process.env.NODE_ENV ?? "development") === "development"

function createClient() {
  if (!isDevelopment) {
    return new PrismaClient()
  }
  const client = new PrismaClient({ log: [{ emit: "event", level: "query" }] })
  client.$on("query", (event) => {
    if (event.duration > SLOW_QUERY_MS) {
      console.warn(`Медленный запрос (${event.duration} мс): ${event.query}`)
    }
  })
  return client
}

export const prisma = globalThis.prismaClient ?? createClient()

if (isDevelopment) {
  globalThis.prismaClient = prisma
}
