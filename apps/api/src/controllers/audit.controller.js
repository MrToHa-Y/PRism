import { listAudit } from "../services/audit.service.js"

export async function list(req, res) {
  res.json(await listAudit(req.valid.query))
}
