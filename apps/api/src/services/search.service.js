import { prisma } from "../config/prisma.js"
import { analysisScopeWhere } from "./access.service.js"

const PER_GROUP = 5

const contains = (q) => ({ contains: q, mode: "insensitive" })

export async function search(user, q) {
  const scope = analysisScopeWhere(user)
  const [analyses, authors, rules] = await Promise.all([
    prisma.analysis.findMany({
      where: { AND: [scope, { OR: [{ title: contains(q) }, { prKey: contains(q) }] }] },
      select: { id: true, prKey: true, title: true, verdict: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PER_GROUP
    }),
    prisma.analysis.groupBy({
      by: ["authorLogin"],
      where: { AND: [scope, { authorLogin: contains(q) }] },
      _count: { authorLogin: true },
      orderBy: [{ _count: { authorLogin: "desc" } }, { authorLogin: "asc" }],
      take: PER_GROUP
    }),
    prisma.rule.findMany({
      where: { OR: [{ code: contains(q) }, { name: contains(q) }] },
      select: { id: true, code: true, name: true, category: true },
      orderBy: { id: "asc" },
      take: PER_GROUP
    })
  ])
  return {
    analyses,
    authors: authors.map((group) => ({
      login: group.authorLogin,
      analyses: group._count.authorLogin
    })),
    rules
  }
}
