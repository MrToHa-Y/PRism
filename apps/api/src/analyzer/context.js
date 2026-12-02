import { daysBetween } from "../utils/time.js"
import { classifyFile, computeDiffMetrics } from "./metrics.js"

const DAY_MS = 24 * 60 * 60 * 1000
const CO_AUTHOR = /^co-authored-by:\s*(.+?)\s*<([^>]*)>\s*$/gim

export function parseCoAuthors(message) {
  return [...(message ?? "").matchAll(CO_AUTHOR)].map(([, name, email]) => ({ name, email }))
}

function normalizePull(pull) {
  return {
    number: pull.number,
    title: pull.title ?? "",
    body: pull.body ?? "",
    url: pull.html_url,
    draft: Boolean(pull.draft),
    headRef: pull.head?.ref ?? null,
    headSha: pull.head?.sha,
    headRepoFullName: pull.head?.repo?.full_name ?? null,
    baseRef: pull.base?.ref ?? null,
    createdAt: pull.created_at,
    additions: pull.additions ?? 0,
    deletions: pull.deletions ?? 0,
    changedFiles: pull.changed_files ?? 0
  }
}

function normalizeAuthor(user, repos, now) {
  const ownRepos = repos.filter((repo) => !repo.fork).length
  return {
    login: user.login,
    name: user.name ?? null,
    bio: user.bio ?? null,
    createdAt: user.created_at,
    avatarUrl: user.avatar_url ?? null,
    publicRepos: user.public_repos ?? 0,
    accountAgeDays: Math.max(0, daysBetween(user.created_at, now)),
    ownRepos,
    forkRepos: repos.length - ownRepos
  }
}

function normalizeActivity({ recent, prs, mergedInRepo }) {
  const recentItems = recent.items ?? []
  const prItems = prs.items ?? []
  const mergedRecent = prItems.filter((item) => item.pull_request?.merged_at).length
  return {
    prsLast24h: recent.total_count ?? recentItems.length,
    reposLast24h: new Set(recentItems.map((item) => item.repository_url)).size,
    recentPrs: prItems.length,
    mergedRecent,
    mergeRatio: prItems.length > 0 ? mergedRecent / prItems.length : null,
    isFirstContribution: mergedInRepo === 0
  }
}

function normalizeCommit(entry) {
  const message = entry.commit?.message ?? ""
  return {
    sha: entry.sha,
    message,
    authorLogin: entry.author?.login ?? null,
    authorName: entry.commit?.author?.name ?? null,
    authorEmail: entry.commit?.author?.email ?? null,
    coAuthors: parseCoAuthors(message)
  }
}

function normalizeFile(file) {
  return {
    filename: file.filename,
    status: file.status,
    additions: file.additions ?? 0,
    deletions: file.deletions ?? 0,
    changes: file.changes ?? (file.additions ?? 0) + (file.deletions ?? 0),
    kind: classifyFile(file.filename),
    patch: file.patch ?? ""
  }
}

export async function buildContext(client, { owner, repo, number }, options = {}) {
  const now = new Date(options.now ?? client.fixedNow ?? Date.now())
  const fullName = `${owner}/${repo}`
  const pull = await client.getPull(owner, repo, number)
  const login = pull.user?.login
  const since = new Date(now.getTime() - DAY_MS).toISOString()

  const [files, commits, user, repos, prs, recent, mergedInRepo] = await Promise.all([
    client.listFiles(owner, repo, number),
    client.listCommits(owner, repo, number),
    client.getUser(login),
    client.listUserRepos(login),
    client.searchAuthorPrs(login),
    client.searchAuthorRecent(login, since),
    client.countMergedInRepo(login, fullName)
  ])

  const normalizedFiles = files.map(normalizeFile)
  return {
    now: now.toISOString(),
    repository: {
      owner,
      repo,
      fullName,
      defaultBranch: pull.base?.repo?.default_branch ?? null
    },
    pr: normalizePull(pull),
    author: normalizeAuthor(user, repos, now),
    authorActivity: normalizeActivity({ recent, prs, mergedInRepo }),
    commits: commits.map(normalizeCommit),
    files: normalizedFiles,
    metrics: computeDiffMetrics(normalizedFiles)
  }
}
