import * as statsService from "../services/stats.service.js"

export async function overview(req, res) {
  res.json(await statsService.overview(req.user, req.valid.query))
}

export async function trends(req, res) {
  res.json(await statsService.trends(req.user, req.valid.query))
}

export async function rulesPrecision(_req, res) {
  res.json(await statsService.rulesPrecision())
}
