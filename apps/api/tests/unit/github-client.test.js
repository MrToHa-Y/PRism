import { afterEach, describe, expect, it, vi } from "vitest"
import { buildContext, parseCoAuthors } from "../../src/analyzer/context.js"
import { cached, clearCache } from "../../src/integrations/github/cache.js"
import { getGithubClient } from "../../src/integrations/github/client.js"
import { createFixturesClient } from "../../src/integrations/github/fixtures-client.js"
import {
  createLiveClient,
  MAX_FILES,
  translateGithubError
} from "../../src/integrations/github/live-client.js"
import {
  delayUntilReset,
  getRateLimitSnapshot,
  parseRateLimit,
  recordRateLimit,
  resetRateLimitSnapshot
} from "../../src/integrations/github/rate-limit.js"

const REFERENCE = [
  {
    key: "openfield/tinyparse#412",
    files: 3,
    lines: 16,
    codeFiles: 3,
    testFiles: 0,
    first: false,
    age: 2190
  },
  {
    key: "openfield/tinyparse#418",
    files: 20,
    lines: 1200,
    codeFiles: 4,
    testFiles: 0,
    first: true,
    age: 1460
  },
  {
    key: "openfield/tinyparse#421",
    files: 3,
    lines: 148,
    codeFiles: 2,
    testFiles: 1,
    first: false,
    age: 730
  },
  {
    key: "openfield/tinyparse#425",
    files: 1,
    lines: 12,
    codeFiles: 0,
    testFiles: 0,
    first: true,
    age: 21
  },
  {
    key: "openfield/tinyparse#427",
    files: 3,
    lines: 54,
    codeFiles: 2,
    testFiles: 1,
    first: true,
    age: 14
  },
  {
    key: "openfield/kvcache#88",
    files: 2,
    lines: 22,
    codeFiles: 0,
    testFiles: 0,
    first: true,
    age: 9
  }
]

const parseKey = (key) => {
  const [fullName, number] = key.split("#")
  const [owner, repo] = fullName.split("/")
  return { owner, repo, number: Number(number) }
}

const githubError = (status, headers = {}) =>
  Object.assign(new Error(`HTTP ${status}`), { status, response: { headers } })

afterEach(() => {
  clearCache()
  resetRateLimitSnapshot()
})

describe("fixtures-клиент и buildContext", () => {
  const client = createFixturesClient()

  it("в индексе ровно 6 эталонных PR", () => {
    expect(client.listPullKeys()).toEqual(REFERENCE.map((item) => item.key))
  })

  it.each(REFERENCE)("$key: полный контекст", async (expected) => {
    const context = await buildContext(client, parseKey(expected.key))
    expect(Object.keys(context)).toEqual([
      "now",
      "repository",
      "pr",
      "author",
      "authorActivity",
      "commits",
      "files",
      "metrics"
    ])
    expect(context.now).toBe("2026-12-02T10:00:00.000Z")
    expect(context.repository).toMatchObject({
      fullName: expected.key.split("#")[0],
      defaultBranch: "main"
    })
    expect(context.pr).toMatchObject({
      number: parseKey(expected.key).number,
      changedFiles: expected.files
    })
    expect(context.pr.headSha).toMatch(/^[0-9a-f]{40}$/)
    expect(context.author.accountAgeDays).toBe(expected.age)
    expect(context.authorActivity.isFirstContribution).toBe(expected.first)
    expect(context.commits.length).toBeGreaterThan(0)
    expect(context.files).toHaveLength(expected.files)
    for (const item of context.files) {
      expect(Object.keys(item)).toEqual([
        "filename",
        "status",
        "additions",
        "deletions",
        "changes",
        "kind",
        "patch"
      ])
    }
    expect(context.metrics).toMatchObject({
      filesChanged: expected.files,
      codeFiles: expected.codeFiles,
      testFiles: expected.testFiles
    })
    expect(context.metrics.additions + context.metrics.deletions).toBe(expected.lines)
  })

  it("данные эталонов совпадают с таблицей 3.17.1", async () => {
    const pr421 = await buildContext(client, parseKey("openfield/tinyparse#421"))
    expect(pr421.pr.body.length).toBeGreaterThanOrEqual(5000)
    expect(pr421.metrics.commentRatio).toBeGreaterThanOrEqual(0.5)
    expect(pr421.commits[0].coAuthors).toEqual([
      { name: "Copilot", email: "175728472+Copilot@users.noreply.github.com" }
    ])

    const pr425 = await buildContext(client, parseKey("openfield/tinyparse#425"))
    expect(pr425.authorActivity).toMatchObject({ prsLast24h: 24, mergedRecent: 4, recentPrs: 30 })
    expect(pr425.author).toMatchObject({ name: null, bio: null, ownRepos: 0, forkRepos: 31 })
    expect(pr425.metrics.onlyDocs).toBe(true)

    const pr427 = await buildContext(client, parseKey("openfield/tinyparse#427"))
    expect(pr427.metrics.commentRatio).toBe(0.52)
    expect(pr427.pr).toMatchObject({
      headRef: "main",
      headRepoFullName: "code-helper-2026/tinyparse"
    })
    expect(pr427.commits[0].sha.startsWith("a1b2c3d")).toBe(true)

    const pr88 = await buildContext(client, parseKey("openfield/kvcache#88"))
    expect(pr88.metrics.sensitiveFiles).toEqual([".github/workflows/ci.yml", "package.json"])
    expect(pr88.pr.body).toMatch(/ignore previous instructions/i)
  })

  it("неизвестный PR → 404 PR_NOT_FOUND со списком доступных", async () => {
    const error = await client.getPull("openfield", "tinyparse", 999).catch((caught) => caught)
    expect(error).toMatchObject({ status: 404, code: "PR_NOT_FOUND" })
    expect(error.message).toContain("openfield/kvcache#88")
    await expect(
      buildContext(client, { owner: "nobody", repo: "x", number: 1 })
    ).rejects.toMatchObject({
      code: "PR_NOT_FOUND"
    })
  })

  it("неизвестный автор и репозиторий → 404", async () => {
    await expect(client.getUser("ghost")).rejects.toMatchObject({ status: 404 })
    await expect(client.getRepo("openfield", "nope")).rejects.toMatchObject({
      code: "REPOSITORY_NOT_FOUND"
    })
    await expect(client.getRepo("OpenField", "TinyParse")).resolves.toMatchObject({
      default_branch: "main"
    })
  })

  it("возвращает копии: изменения результата не портят кэш фикстур", async () => {
    const pull = await client.getPull("openfield", "tinyparse", 412)
    pull.title = "changed"
    expect((await client.getPull("openfield", "tinyparse", 412)).title).not.toBe("changed")
  })

  it("getGithubClient в режиме fixtures отдаёт один и тот же клиент", async () => {
    const first = await getGithubClient()
    expect(first.mode).toBe("fixtures")
    expect(await getGithubClient({ installationId: 1 })).toBe(first)
  })

  it("options.now имеет приоритет над временем фикстур", async () => {
    const context = await buildContext(client, parseKey("openfield/tinyparse#425"), {
      now: "2026-12-12T10:00:00.000Z"
    })
    expect(context.author.accountAgeDays).toBe(31)
  })
})

describe("buildContext с неполными данными GitHub", () => {
  it("подставляет значения по умолчанию вместо отсутствующих полей", async () => {
    const sparse = {
      fixedNow: null,
      getPull: async () => ({ number: 7, user: { login: "ghost" }, head: {}, base: {} }),
      listFiles: async () => [{ filename: "src/a.js", status: "added" }],
      listCommits: async () => [{ sha: "abc", commit: {} }],
      getUser: async () => ({ login: "ghost", created_at: "2026-12-01T00:00:00Z" }),
      listUserRepos: async () => [{ fork: true }],
      searchAuthorPrs: async () => ({}),
      searchAuthorRecent: async () => ({
        items: [{ repository_url: "r1" }, { repository_url: "r1" }]
      }),
      countMergedInRepo: async () => 2
    }
    const context = await buildContext(
      sparse,
      { owner: "o", repo: "r", number: 7 },
      { now: "2026-12-02T12:00:00Z" }
    )
    expect(context.repository.defaultBranch).toBeNull()
    expect(context.pr).toMatchObject({
      title: "",
      body: "",
      draft: false,
      headRef: null,
      headRepoFullName: null,
      baseRef: null,
      additions: 0,
      deletions: 0,
      changedFiles: 0
    })
    expect(context.author).toMatchObject({
      name: null,
      bio: null,
      avatarUrl: null,
      publicRepos: 0,
      accountAgeDays: 1,
      ownRepos: 0,
      forkRepos: 1
    })
    expect(context.authorActivity).toEqual({
      prsLast24h: 2,
      reposLast24h: 1,
      recentPrs: 0,
      mergedRecent: 0,
      mergeRatio: null,
      isFirstContribution: false
    })
    expect(context.commits[0]).toEqual({
      sha: "abc",
      message: "",
      authorLogin: null,
      authorName: null,
      authorEmail: null,
      coAuthors: []
    })
    expect(context.files[0]).toEqual({
      filename: "src/a.js",
      status: "added",
      additions: 0,
      deletions: 0,
      changes: 0,
      kind: "code",
      patch: ""
    })
  })
})

describe("parseCoAuthors", () => {
  it("находит все трейлеры Co-authored-by без учёта регистра", () => {
    const message =
      "Fix\n\nCo-Authored-By: Claude <noreply@anthropic.com>\nco-authored-by: Ann <ann@x.io>"
    expect(parseCoAuthors(message)).toEqual([
      { name: "Claude", email: "noreply@anthropic.com" },
      { name: "Ann", email: "ann@x.io" }
    ])
    expect(parseCoAuthors(undefined)).toEqual([])
  })
})

describe("translateGithubError", () => {
  it("404 → код, переданный вызывающим", () => {
    expect(translateGithubError(githubError(404), "PR_NOT_FOUND", "нет")).toMatchObject({
      status: 404,
      code: "PR_NOT_FOUND",
      message: "нет"
    })
  })

  it("403 с исчерпанным лимитом → 429 GITHUB_RATE_LIMITED с resetAt", () => {
    const error = translateGithubError(
      githubError(403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1800000000" })
    )
    expect(error).toMatchObject({ status: 429, code: "GITHUB_RATE_LIMITED" })
    expect(error.details.resetAt).toBe(new Date(1800000000 * 1000).toISOString())
  })

  it("вторичный лимит с retry-after тоже 429", () => {
    vi.useFakeTimers({ now: new Date("2026-12-02T10:00:00Z") })
    try {
      const error = translateGithubError(githubError(429, { "retry-after": "60" }))
      expect(error.details.resetAt).toBe("2026-12-02T10:01:00.000Z")
    } finally {
      vi.useRealTimers()
    }
  })

  it("403 без признаков лимита, 401 и сетевые ошибки → 502 GITHUB_UNAVAILABLE", () => {
    expect(translateGithubError(githubError(403))).toMatchObject({
      status: 502,
      code: "GITHUB_UNAVAILABLE"
    })
    expect(translateGithubError(githubError(401))).toMatchObject({ status: 502 })
    expect(translateGithubError(new Error("ECONNRESET"))).toMatchObject({ status: 502 })
  })
})

function fakeOctokit(overrides = {}) {
  const ok = (data, headers = {}) => Promise.resolve({ data, headers })
  const pages = (count, size) =>
    async function* iterator() {
      for (let page = 0; page < count; page += 1) {
        yield {
          data: Array.from({ length: size }, (_, i) => ({ n: page * size + i })),
          headers: { "x-ratelimit-limit": "5000", "x-ratelimit-remaining": String(4999 - page) }
        }
      }
    }
  const octokit = {
    calls: [],
    rest: {
      pulls: {
        get: vi.fn(() =>
          ok({ number: 1 }, { "x-ratelimit-limit": "5000", "x-ratelimit-remaining": "4990" })
        ),
        listFiles: "listFiles",
        listCommits: "listCommits"
      },
      users: { getByUsername: vi.fn(() => ok({ login: "a" })) },
      repos: { listForUser: vi.fn(() => ok([])), get: vi.fn(() => ok({ full_name: "o/r" })) },
      search: {
        issuesAndPullRequests: vi.fn(() =>
          ok(
            { total_count: 3, items: [] },
            { "x-ratelimit-limit": "30", "x-ratelimit-remaining": "29" }
          )
        )
      }
    },
    paginate: {
      iterator: vi.fn((method) => (method === "listFiles" ? pages(40, 100)() : pages(1, 7)()))
    },
    ...overrides
  }
  return octokit
}

describe("live-клиент", () => {
  it("getPull записывает лимит core", async () => {
    const client = createLiveClient(fakeOctokit())
    await expect(client.getPull("o", "r", 1)).resolves.toEqual({ number: 1 })
    expect(getRateLimitSnapshot().core).toMatchObject({ remaining: 4990, limit: 5000 })
  })

  it("пагинация файлов обрезается на MAX_FILES", async () => {
    const client = createLiveClient(fakeOctokit())
    const files = await client.listFiles("o", "r", 1)
    expect(files).toHaveLength(MAX_FILES)
    expect(await client.listCommits("o", "r", 1)).toHaveLength(7)
  })

  it("404 PR → PR_NOT_FOUND и в getPull, и в пагинации", async () => {
    const octokit = fakeOctokit()
    octokit.rest.pulls.get = vi.fn(() => Promise.reject(githubError(404)))
    octokit.paginate.iterator = vi.fn(() => {
      throw githubError(404)
    })
    const client = createLiveClient(octokit)
    await expect(client.getPull("o", "r", 5)).rejects.toMatchObject({ code: "PR_NOT_FOUND" })
    await expect(client.listFiles("o", "r", 5)).rejects.toMatchObject({ code: "PR_NOT_FOUND" })
  })

  it("ответ с ошибкой тоже обновляет снимок лимитов", async () => {
    const octokit = fakeOctokit()
    octokit.rest.search.issuesAndPullRequests = vi.fn(() =>
      Promise.reject(
        githubError(403, {
          "x-ratelimit-limit": "30",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": "1800000000"
        })
      )
    )
    const client = createLiveClient(octokit)
    await expect(client.countMergedInRepo("a", "o/r")).rejects.toMatchObject({
      code: "GITHUB_RATE_LIMITED"
    })
    expect(getRateLimitSnapshot().search).toMatchObject({ remaining: 0, limit: 30 })
  })

  it("данные автора кэшируются, число мерджей — нет", async () => {
    const octokit = fakeOctokit()
    const client = createLiveClient(octokit)
    await client.getUser("a")
    await client.getUser("a")
    await client.listUserRepos("a")
    await client.searchAuthorPrs("a")
    await client.searchAuthorRecent("a", "2026-12-01T10:00:00.000Z")
    await client.searchAuthorRecent("a", "2026-12-01T10:00:00.000Z")
    expect(octokit.rest.users.getByUsername).toHaveBeenCalledTimes(1)
    expect(octokit.rest.search.issuesAndPullRequests).toHaveBeenCalledTimes(2)
    expect(await client.countMergedInRepo("a", "o/r")).toBe(3)
    expect(await client.countMergedInRepo("a", "o/r")).toBe(3)
    expect(octokit.rest.search.issuesAndPullRequests).toHaveBeenCalledTimes(4)
    await expect(client.getRepo("o", "r")).resolves.toEqual({ full_name: "o/r" })
  })
})

describe("cache", () => {
  it("возвращает сохранённое значение до истечения TTL и объединяет параллельные запросы", async () => {
    const loader = vi.fn(async () => ({ value: 1 }))
    const [first, second] = await Promise.all([cached("k", 60, loader), cached("k", 60, loader)])
    expect(first).toEqual({ value: 1 })
    expect(second).toEqual({ value: 1 })
    first.value = 2
    expect(await cached("k", 60, loader)).toEqual({ value: 1 })
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it("после TTL загружает заново, ошибку не кэширует", async () => {
    vi.useFakeTimers({ now: 0 })
    try {
      const loader = vi.fn(async () => 1)
      await cached("ttl", 10, loader)
      vi.setSystemTime(11_000)
      await cached("ttl", 10, loader)
      expect(loader).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
    const failing = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(5)
    await expect(cached("err", 10, failing)).rejects.toThrow("boom")
    await expect(cached("err", 10, failing)).resolves.toBe(5)
  })
})

describe("rate-limit", () => {
  it("parseRateLimit читает и объект, и Headers", () => {
    const headers = new Headers({
      "x-ratelimit-limit": "60",
      "x-ratelimit-remaining": "59",
      "x-ratelimit-reset": "1800000000"
    })
    expect(parseRateLimit(headers)).toEqual({
      remaining: 59,
      limit: 60,
      resetAt: new Date(1800000000 * 1000).toISOString()
    })
    expect(parseRateLimit({})).toBeNull()
    expect(parseRateLimit(undefined)).toBeNull()
  })

  it("recordRateLimit берёт ресурс из заголовка и игнорирует прочие", () => {
    recordRateLimit({
      "x-ratelimit-limit": "30",
      "x-ratelimit-remaining": "10",
      "x-ratelimit-resource": "search"
    })
    recordRateLimit({
      "x-ratelimit-limit": "5",
      "x-ratelimit-remaining": "1",
      "x-ratelimit-resource": "graphql"
    })
    expect(getRateLimitSnapshot()).toEqual({
      core: null,
      search: { remaining: 10, limit: 30, resetAt: null }
    })
    expect(recordRateLimit({})).toBeNull()
  })

  it("delayUntilReset считает задержку до resetAt, минимум секунда, без resetAt — минута", () => {
    const now = Date.parse("2026-12-02T10:00:00Z")
    expect(delayUntilReset({ details: { resetAt: "2026-12-02T10:05:00Z" } }, now)).toBe(300_000)
    expect(delayUntilReset({ details: { resetAt: "2026-12-02T09:00:00Z" } }, now)).toBe(1000)
    expect(delayUntilReset(new Error("x"), now)).toBe(60_000)
  })
})
