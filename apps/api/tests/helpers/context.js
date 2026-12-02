import { computeDiffMetrics, classifyFile } from "../../src/analyzer/metrics.js"

export function makeFile(filename, addedCount = 1, extra = {}) {
  const lines = Array.from({ length: addedCount }, (_, i) => `+const line${i} = ${i}`)
  return {
    filename,
    status: "modified",
    additions: addedCount,
    deletions: 0,
    changes: addedCount,
    kind: classifyFile(filename),
    patch: ["@@ -1,0 +1,1 @@", ...lines].join("\n"),
    ...extra
  }
}

export function makeContext(overrides = {}) {
  const files = overrides.files ?? [makeFile("src/a.js", 3), makeFile("test/a.test.js", 2)]
  const base = {
    now: "2026-12-02T10:00:00.000Z",
    repository: {
      owner: "openfield",
      repo: "tinyparse",
      fullName: "openfield/tinyparse",
      defaultBranch: "main"
    },
    pr: {
      number: 1,
      title: "Fix tokenizer bounds",
      body: "Fixes #10. The loop stopped one character early.",
      url: "https://github.com/openfield/tinyparse/pull/1",
      draft: false,
      headRef: "fix/bounds",
      headSha: "a".repeat(40),
      headRepoFullName: "dev/tinyparse",
      baseRef: "main",
      createdAt: "2026-12-02T08:00:00Z",
      additions: 5,
      deletions: 0,
      changedFiles: 2
    },
    author: {
      login: "dev",
      name: "Dev Person",
      bio: "Parsers",
      createdAt: "2020-01-01T00:00:00Z",
      avatarUrl: null,
      publicRepos: 10,
      accountAgeDays: 2000,
      ownRepos: 8,
      forkRepos: 2
    },
    authorActivity: {
      prsLast24h: 1,
      reposLast24h: 1,
      recentPrs: 20,
      mergedRecent: 15,
      mergeRatio: 0.75,
      isFirstContribution: false
    },
    commits: [
      {
        sha: "b".repeat(40),
        message: "Fix tokenizer bounds",
        authorLogin: "dev",
        authorName: "Dev Person",
        authorEmail: "dev@example.com",
        coAuthors: []
      }
    ]
  }
  const context = {
    ...base,
    ...overrides,
    repository: { ...base.repository, ...overrides.repository },
    pr: { ...base.pr, ...overrides.pr },
    author: { ...base.author, ...overrides.author },
    authorActivity: { ...base.authorActivity, ...overrides.authorActivity },
    commits: overrides.commits ?? base.commits,
    files
  }
  context.metrics = { ...computeDiffMetrics(files), ...overrides.metrics }
  return context
}

export function commit(message, extra = {}) {
  return {
    sha: "c".repeat(40),
    message,
    authorLogin: "dev",
    authorName: "Dev",
    authorEmail: "dev@example.com",
    coAuthors: [],
    ...extra
  }
}
