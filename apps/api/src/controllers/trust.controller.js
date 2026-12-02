import * as trustService from "../services/trust.service.js"

const meta = (req) => ({ requestId: req.id })

export async function list(req, res) {
  res.json(await trustService.listTrust(req.valid.query))
}

export async function create(req, res) {
  res.status(201).json(await trustService.createTrust(req.user, req.valid.body, meta(req)))
}

export async function update(req, res) {
  res.json(await trustService.updateTrust(req.user, req.valid.params.id, req.valid.body, meta(req)))
}

export async function remove(req, res) {
  await trustService.removeTrust(req.user, req.valid.params.id, meta(req))
  res.status(204).end()
}
