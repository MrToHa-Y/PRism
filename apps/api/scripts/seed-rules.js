import { seedRules } from "../prisma/seed/rules.js"
import { prisma } from "../src/config/prisma.js"

try {
  const rules = await seedRules(prisma)
  console.log(
    `Правила на месте: ${rules.length}. Веса и включённость, заданные в админке, сохранены`
  )
} catch (error) {
  console.error("Не удалось записать правила:", error)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
