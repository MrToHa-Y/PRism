import * as demoService from "../services/demo.service.js"

export async function list(_req, res) {
  res.json(await demoService.listReference())
}

export async function getById(req, res) {
  res.json(await demoService.getReference(req.valid.params.id))
}
