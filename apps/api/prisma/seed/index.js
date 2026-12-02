import { prisma } from "../../src/config/prisma.js"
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
  await prisma.$disconnect()
}
