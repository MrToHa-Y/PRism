import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { App } from "octokit"
import { env } from "../../config/env.js"
import { flags } from "../../config/flags.js"
import { logger } from "../../config/logger.js"

let app

export function getGithubApp() {
  if (!flags.githubApp) {
    return null
  }
  if (app) {
    return app
  }
  const keyPath = resolve(env.GITHUB_APP_PRIVATE_KEY_PATH)
  if (!env.GITHUB_APP_ID || !existsSync(keyPath)) {
    logger.warn("GitHub App включён, но ID или файл ключа не найден")
    return null
  }
  app = new App({ appId: env.GITHUB_APP_ID, privateKey: readFileSync(keyPath, "utf8") })
  return app
}

export async function getInstallationOctokit(installationId) {
  const githubApp = getGithubApp()
  if (!githubApp) {
    return null
  }
  return githubApp.getInstallationOctokit(installationId)
}

export async function listInstallationRepos(installationId) {
  const octokit = await getInstallationOctokit(installationId)
  if (!octokit) {
    return []
  }
  return octokit.paginate(octokit.rest.apps.listReposAccessibleToInstallation, { per_page: 100 })
}
