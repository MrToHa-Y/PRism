import { getHealth, getPublicConfig, getReadiness, getStatus } from "../services/system.service.js"

export function health(_req, res) {
  res.json(getHealth())
}

export async function ready(_req, res) {
  const { ok, db, redis } = await getReadiness()
  res.status(ok ? 200 : 503).json({ status: ok ? "ready" : "not_ready", db, redis })
}

export function config(_req, res) {
  res.json(getPublicConfig())
}

export async function status(_req, res) {
  res.json(await getStatus())
}
