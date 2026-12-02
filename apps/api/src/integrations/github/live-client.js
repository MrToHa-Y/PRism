import { HttpError, badGateway, notFound } from "../../utils/HttpError.js"
import { cached, TTL } from "./cache.js"
import { recordRateLimit } from "./rate-limit.js"
import { recordGithubError } from "../../metrics/prometheus.js"

export const MAX_FILES = 3000
export const MAX_COMMITS = 250

function headerValue(headers, name) {
  return headers?.[name] ?? headers?.[name.toLowerCase()]
}

function rateLimitedError(headers) {
  const reset = Number(headerValue(headers, "x-ratelimit-reset"))
  const retryAfter = Number(headerValue(headers, "retry-after"))
  let resetAt = null
  if (Number.isFinite(reset) && reset > 0) {
    resetAt = new Date(reset * 1000).toISOString()
  } else if (Number.isFinite(retryAfter) && retryAfter > 0) {
    resetAt = new Date(Date.now() + retryAfter * 1000).toISOString()
  }
  return new HttpError(429, "GITHUB_RATE_LIMITED", "Исчерпан лимит запросов к GitHub", { resetAt })
}

export function translateGithubError(error, notFoundCode = "NOT_FOUND", notFoundMessage) {
  if (error instanceof HttpError) {
    return error
  }
  const status = error?.status
  const headers = error?.response?.headers
  if (status === 404) {
    return notFound(notFoundCode, notFoundMessage ?? "Не найдено на GitHub")
  }
  const exhausted = headerValue(headers, "x-ratelimit-remaining") === "0"
  const secondary = Boolean(headerValue(headers, "retry-after"))
  if (status === 429 || (status === 403 && (exhausted || secondary))) {
    return rateLimitedError(headers)
  }
  if (status === 401) {
    return badGateway("GITHUB_UNAVAILABLE", "GitHub отклонил токен доступа")
  }
  return badGateway()
}

function countedError(error) {
  recordGithubError(error)
  return error
}

async function call(request, { resource, notFoundCode, notFoundMessage } = {}) {
  try {
    const response = await request()
    recordRateLimit(response.headers, resource)
    return response.data
  } catch (error) {
    if (error?.response?.headers) {
      recordRateLimit(error.response.headers, resource)
    }
    throw countedError(translateGithubError(error, notFoundCode, notFoundMessage))
  }
}

async function collect(octokit, method, params, max, errorOptions) {
  const items = []
  try {
    for await (const response of octokit.paginate.iterator(method, { ...params, per_page: 100 })) {
      recordRateLimit(response.headers)
      items.push(...response.data)
      if (items.length >= max) {
        break
      }
    }
  } catch (error) {
    throw countedError(
      translateGithubError(error, errorOptions.notFoundCode, errorOptions.notFoundMessage)
    )
  }
  return items.slice(0, max)
}

export function createLiveClient(octokit) {
  const prNotFound = (owner, repo, number) => ({
    notFoundCode: "PR_NOT_FOUND",
    notFoundMessage: `Пул-реквест ${owner}/${repo}#${number} не найден на GitHub`
  })

  const search = (q, extra = {}) =>
    call(() => octokit.rest.search.issuesAndPullRequests({ q, ...extra }), { resource: "search" })

  return {
    mode: "live",
    fixedNow: null,
    getPull(owner, repo, number) {
      return call(
        () => octokit.rest.pulls.get({ owner, repo, pull_number: number }),
        prNotFound(owner, repo, number)
      )
    },
    listFiles(owner, repo, number) {
      return collect(
        octokit,
        octokit.rest.pulls.listFiles,
        { owner, repo, pull_number: number },
        MAX_FILES,
        prNotFound(owner, repo, number)
      )
    },
    listCommits(owner, repo, number) {
      return collect(
        octokit,
        octokit.rest.pulls.listCommits,
        { owner, repo, pull_number: number },
        MAX_COMMITS,
        prNotFound(owner, repo, number)
      )
    },
    getUser(login) {
      return cached(`gh:user:${login}`, TTL.user, () =>
        call(() => octokit.rest.users.getByUsername({ username: login }), {
          notFoundMessage: `Пользователь ${login} не найден на GitHub`
        })
      )
    },
    listUserRepos(login) {
      return cached(`gh:repos:${login}`, TTL.repos, () =>
        call(() =>
          octokit.rest.repos.listForUser({ username: login, type: "owner", per_page: 100 })
        )
      )
    },
    searchAuthorPrs(login) {
      return cached(`gh:prs:${login}`, TTL.prs, () =>
        search(`type:pr author:${login}`, { sort: "created", order: "desc", per_page: 50 })
      )
    },
    searchAuthorRecent(login, sinceIso) {
      return cached(`gh:recent:${login}`, TTL.recent, () =>
        search(`type:pr author:${login} created:>=${sinceIso}`, { per_page: 100 })
      )
    },
    async countMergedInRepo(login, fullName) {
      const result = await search(`type:pr author:${login} repo:${fullName} is:merged`, {
        per_page: 1
      })
      return result.total_count
    },
    getRepo(owner, repo) {
      return call(() => octokit.rest.repos.get({ owner, repo }), {
        notFoundCode: "REPOSITORY_NOT_FOUND",
        notFoundMessage: `Репозиторий ${owner}/${repo} не найден на GitHub`
      })
    }
  }
}
