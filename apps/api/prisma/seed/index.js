import { env } from "../../src/config/env.js"
import { prisma } from "../../src/config/prisma.js"
import { closeRedis } from "../../src/config/redis.js"
import { closeQueues } from "../../src/queue/queues.js"
import { seedDemoHistory } from "./demo-history.js"
import { seedReferenceAnalyses } from "./reference-analyses.js"
import { seedRepositories } from "./repositories.js"
import { seedRules } from "./rules.js"
import { seedUsers } from "./users.js"

async function main() {
  const users = await seedUsers(prisma)
  const rules = await seedRules(prisma)
  const repositories = await seedRepositories(prisma, users)
  const reference = await seedReferenceAnalyses(prisma, users)
  for (const item of reference) {
    console.log(`Эталон ${item.key}: ${item.score} ${item.verdict}`)
  }
  if (env.SEED_DEMO_HISTORY) {
    const history = await seedDemoHistory(prisma, { users })
    console.log(
      `Демо-история: ${history.created} анализов за 60 дней (заменено ${history.replaced})`
    )
  } else {
    console.log("Демо-история пропущена: SEED_DEMO_HISTORY=false")
  }
  const [userCount, ruleCount, repositoryCount] = await Promise.all([
    prisma.user.count(),
    prisma.rule.count(),
    prisma.repository.count()
  ])
  console.log(
    `Сид готов: пользователей ${userCount}, правил ${ruleCount}, репозиториев ${repositoryCount} (обработано ${Object.keys(users).length} / ${rules.length} / ${repositories.length})`
  )
}

try {
  await main()
} catch (error) {
  console.error("Сид завершился с ошибкой:", error)
  process.exitCode = 1
} finally {
  await closeQueues()
  await closeRedis()
  await prisma.$disconnect()
}
