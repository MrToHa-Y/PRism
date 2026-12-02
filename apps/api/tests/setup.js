import { assertTestDatabase, TEST_DATABASE_URL } from "./test-env.js"
import { afterAll, afterEach, beforeAll } from "vitest"
import { seedRules } from "../prisma/seed/rules.js"
import { prisma } from "../src/config/prisma.js"
import { resetRateLimits } from "../src/middleware/rateLimit.js"
import { resetLlmMemory } from "../src/integrations/llm/budget.js"
import { resetLlmProvider } from "../src/integrations/llm/provider.js"
import { clearRulesCache } from "../src/services/rule.service.js"

assertTestDatabase(TEST_DATABASE_URL)

async function resetDatabase() {
  const tables = await prisma.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `
  const list = tables.map(({ tablename }) => `"public"."${tablename}"`).join(", ")
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`)
  await seedRules(prisma)
  await resetRateLimits()
  clearRulesCache()
  resetLlmMemory()
  resetLlmProvider()
}

beforeAll(resetDatabase)
afterEach(resetDatabase)
afterAll(() => prisma.$disconnect())
