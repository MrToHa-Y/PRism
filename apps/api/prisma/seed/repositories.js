const DEMO_REPOSITORIES = [
  { fullName: "openfield/tinyparse", isDemo: true, autoAnalyze: true },
  { fullName: "openfield/kvcache", isDemo: true, autoAnalyze: true },
  { fullName: "mrtoha/prism", isDemo: false, autoAnalyze: true }
]

export async function seedRepositories(prisma, users) {
  const repositories = []
  for (const repository of DEMO_REPOSITORIES) {
    const [owner, name] = repository.fullName.split("/")
    const saved = await prisma.repository.upsert({
      where: { fullName: repository.fullName },
      update: {},
      create: {
        ...repository,
        owner,
        name,
        defaultBranch: "main",
        reviewThreshold: 30,
        slopThreshold: 60,
        addedById: users.maintainer.id
      }
    })
    repositories.push(saved)
  }
  return repositories
}
