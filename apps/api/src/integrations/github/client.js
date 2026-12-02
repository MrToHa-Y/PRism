import { Octokit } from "octokit"
import { env } from "../../config/env.js"
import { APP_VERSION } from "../../config/version.js"
import { getInstallationOctokit } from "./app.js"
import { createFixturesClient } from "./fixtures-client.js"
import { createLiveClient } from "./live-client.js"

let fixturesClient

export function createTokenOctokit(token = env.GITHUB_TOKEN) {
  return new Octokit({
    auth: token || undefined,
    userAgent: `prism-api/${APP_VERSION}`,
    retry: { enabled: false },
    throttle: { onRateLimit: () => false, onSecondaryRateLimit: () => false }
  })
}

export async function getGithubClient({ installationId } = {}) {
  if (env.GITHUB_MODE === "fixtures") {
    fixturesClient ??= createFixturesClient()
    return fixturesClient
  }
  const installationOctokit = installationId ? await getInstallationOctokit(installationId) : null
  return createLiveClient(installationOctokit ?? createTokenOctokit())
}
