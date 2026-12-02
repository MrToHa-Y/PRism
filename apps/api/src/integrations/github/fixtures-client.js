import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { notFound } from "../../utils/HttpError.js"

export const DEFAULT_FIXTURES_DIR = fileURLToPath(
  new URL("../../../fixtures/github", import.meta.url)
)

function prKey(owner, repo, number) {
  return `${owner}/${repo}#${number}`.toLowerCase()
}

export function createFixturesClient(fixturesDir = DEFAULT_FIXTURES_DIR) {
  const files = new Map()

  function read(...parts) {
    const path = join(fixturesDir, ...parts)
    if (!files.has(path)) {
      files.set(path, JSON.parse(readFileSync(path, "utf8")))
    }
    return structuredClone(files.get(path))
  }

  const index = read("index.json")
  const folders = new Map(
    Object.entries(index.pulls).map(([key, folder]) => [key.toLowerCase(), folder])
  )
  const folderByLogin = new Map()
  for (const folder of folders.values()) {
    folderByLogin.set(read(folder, "author.json").login.toLowerCase(), folder)
  }

  function folderFor(owner, repo, number) {
    const folder = folders.get(prKey(owner, repo, number))
    if (!folder) {
      const available = Object.keys(index.pulls).join(", ")
      throw notFound(
        "PR_NOT_FOUND",
        `Пул-реквест ${owner}/${repo}#${number} не найден в фикстурах. Доступны: ${available}`
      )
    }
    return folder
  }

  function authorFolder(login) {
    const folder = folderByLogin.get(String(login).toLowerCase())
    if (!folder) {
      throw notFound("NOT_FOUND", `Пользователь ${login} не найден в фикстурах`)
    }
    return folder
  }

  return {
    mode: "fixtures",
    fixedNow: index.capturedAt,
    listPullKeys: () => Object.keys(index.pulls),
    async getPull(owner, repo, number) {
      return read(folderFor(owner, repo, number), "pull.json")
    },
    async listFiles(owner, repo, number) {
      return read(folderFor(owner, repo, number), "files.json")
    },
    async listCommits(owner, repo, number) {
      return read(folderFor(owner, repo, number), "commits.json")
    },
    async getUser(login) {
      return read(authorFolder(login), "author.json")
    },
    async listUserRepos(login) {
      return read(authorFolder(login), "author-repos.json")
    },
    async searchAuthorPrs(login) {
      return read(authorFolder(login), "author-prs.json")
    },
    async searchAuthorRecent(login) {
      return read(authorFolder(login), "author-recent.json")
    },
    async countMergedInRepo(login) {
      return read(authorFolder(login), "repo-merged.json").total_count
    },
    async getRepo(owner, repo) {
      const fullName = `${owner}/${repo}`.toLowerCase()
      const found = index.repositories.find((item) => item.full_name.toLowerCase() === fullName)
      if (!found) {
        throw notFound("REPOSITORY_NOT_FOUND", `Репозиторий ${owner}/${repo} не найден в фикстурах`)
      }
      return structuredClone(found)
    }
  }
}
