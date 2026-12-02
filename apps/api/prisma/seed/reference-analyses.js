import { createFixturesClient } from "../../src/integrations/github/fixtures-client.js"
import { createCachedProvider } from "../../src/integrations/llm/cached.js"
import { runAnalysisPipeline } from "../../src/services/analysis-runner.service.js"

function parseKey(key) {
  const [fullName, number] = key.split("#")
  const [owner, repo] = fullName.split("/")
  return { fullName, owner, repo, number: Number(number) }
}

async function ensureRepository(prisma, fixtures, { fullName, owner, repo }, addedById) {
  const existing = await prisma.repository.findUnique({ where: { fullName } })
  if (existing) {
    return existing
  }
  const remote = await fixtures.getRepo(owner, repo)
  return prisma.repository.create({
    data: {
      fullName,
      owner,
      name: repo,
      defaultBranch: remote.default_branch,
      isDemo: true,
      addedById
    }
  })
}

export async function seedReferenceAnalyses(prisma, users, options = {}) {
  const client = options.client ?? createFixturesClient()
  const llmProvider = options.llmProvider ?? createCachedProvider()
  const results = []
  for (const key of client.listPullKeys()) {
    const parsed = parseKey(key)
    const repository = await ensureRepository(prisma, client, parsed, users.maintainer.id)
    const pull = await client.getPull(parsed.owner, parsed.repo, parsed.number)
    const where = {
      repositoryId_prNumber_headSha_isReference: {
        repositoryId: repository.id,
        prNumber: parsed.number,
        headSha: pull.head.sha,
        isReference: true
      }
    }
    const analysis =
      (await prisma.analysis.findUnique({ where })) ??
      (await prisma.analysis.create({
        data: {
          repositoryId: repository.id,
          createdById: users.maintainer.id,
          prNumber: parsed.number,
          prUrl: `https://github.com/${parsed.fullName}/pull/${parsed.number}`,
          prKey: `${parsed.fullName}#${parsed.number}`,
          title: pull.title,
          authorLogin: pull.user.login,
          headSha: pull.head.sha,
          trigger: "SEED",
          isReference: true
        }
      }))
    const done = await runAnalysisPipeline(analysis.id, {
      client,
      llmProvider,
      forceLlm: true,
      llmBudget: false,
      recordMetrics: false,
      throwOnError: true
    })
    results.push({ key, score: done.score, verdict: done.verdict })
  }
  return results
}
