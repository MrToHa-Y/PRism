import * as githubInstall from "../services/github-install.service.js"

export function installUrl(req, res) {
  res.json(githubInstall.buildInstallUrl(req.user))
}

export async function callback(req, res) {
  res.redirect(302, await githubInstall.handleCallback(req.valid.query, { requestId: req.id }))
}
