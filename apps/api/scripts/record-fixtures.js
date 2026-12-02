import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { createLiveClient } from "../src/integrations/github/live-client.js"
import { createTokenOctokit } from "../src/integrations/github/client.js"

const FIXTURES_DIR = fileURLToPath(new URL("../fixtures/github", import.meta.url))
const DAY_MS = 24 * 60 * 60 * 1000
const PR_REF = /^([\w.-]+)\/([\w.-]+)#(\d+)$/

function usage() {
  console.error("Использование: npm run fixtures:record -- owner/repo#123 папка-фикстуры")
  process.exit(1)
}

function writeJson(folder, name, data) {
  writeFileSync(join(FIXTURES_DIR, folder, name), `${JSON.stringify(data, null, 2)}\n`)
}

async function main() {
  const [ref, folder] = process.argv.slice(2)
  const match = PR_REF.exec(ref ?? "")
  if (!match || !folder || !/^[\w-]+$/.test(folder)) {
    usage()
  }
  if (!process.env.GITHUB_TOKEN) {
    console.error("Нужен GITHUB_TOKEN в apps/api/.env: без него лимит GitHub — 60 запросов в час")
    process.exit(1)
  }
  const [, owner, repo, number] = match
  const client = createLiveClient(createTokenOctokit(process.env.GITHUB_TOKEN))
  const capturedAt = new Date()
  const since = new Date(capturedAt.getTime() - DAY_MS).toISOString()

  const pull = await client.getPull(owner, repo, Number(number))
  const login = pull.user.login
  const data = {
    "pull.json": pull,
    "files.json": await client.listFiles(owner, repo, Number(number)),
    "commits.json": await client.listCommits(owner, repo, Number(number)),
    "author.json": await client.getUser(login),
    "author-repos.json": await client.listUserRepos(login),
    "author-prs.json": await client.searchAuthorPrs(login),
    "author-recent.json": await client.searchAuthorRecent(login, since),
    "repo-merged.json": {
      total_count: await client.countMergedInRepo(login, `${owner}/${repo}`)
    }
  }

  mkdirSync(join(FIXTURES_DIR, folder), { recursive: true })
  for (const [name, value] of Object.entries(data)) {
    writeJson(folder, name, value)
  }

  const indexPath = join(FIXTURES_DIR, "index.json")
  const index = JSON.parse(readFileSync(indexPath, "utf8"))
  index.pulls[`${owner}/${repo}#${number}`] = folder
  if (!index.repositories.some((item) => item.full_name === `${owner}/${repo}`)) {
    const repository = await client.getRepo(owner, repo)
    index.repositories.push({
      id: repository.id,
      full_name: repository.full_name,
      name: repository.name,
      owner: { login: repository.owner.login },
      default_branch: repository.default_branch,
      private: repository.private
    })
  }
  writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`)
  console.log(`Записано: fixtures/github/${folder} (${Object.keys(data).length} файлов)`)
  console.log("Проверьте capturedAt в index.json: от него считаются возраст аккаунта и окно 24 ч")
}

main().catch((error) => {
  console.error(`Не удалось записать фикстуру: ${error.code ?? ""} ${error.message}`)
  process.exit(1)
})
