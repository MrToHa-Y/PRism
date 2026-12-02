import * as repositoryService from "../services/repository.service.js"

const meta = (req) => ({ requestId: req.id })

export async function list(req, res) {
  res.json(await repositoryService.listRepositories(req.user, req.valid.query))
}

export async function create(req, res) {
  res
    .status(201)
    .json(await repositoryService.createRepository(req.user, req.valid.body, meta(req)))
}

export async function getById(req, res) {
  res.json(await repositoryService.getRepository(req.user, req.valid.params.id))
}

export async function update(req, res) {
  res.json(
    await repositoryService.updateRepository(
      req.user,
      req.valid.params.id,
      req.valid.body,
      meta(req)
    )
  )
}

export async function remove(req, res) {
  await repositoryService.removeRepository(req.user, req.valid.params.id, meta(req))
  res.status(204).end()
}
