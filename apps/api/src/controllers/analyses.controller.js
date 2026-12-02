import * as analysisService from "../services/analysis.service.js"

const meta = (req) => ({ requestId: req.id })

export async function list(req, res) {
  res.json(await analysisService.listAnalyses(req.user, req.valid.query))
}

export async function create(req, res) {
  res.status(201).json(await analysisService.createManual(req.user, req.valid.body, meta(req)))
}

export async function getById(req, res) {
  res.json(await analysisService.getReport(req.user, req.valid.params.id))
}

export async function decide(req, res) {
  res.json(await analysisService.decide(req.user, req.valid.params.id, req.valid.body, meta(req)))
}

export async function remove(req, res) {
  await analysisService.removeAnalysis(req.user, req.valid.params.id, meta(req))
  res.status(204).end()
}

export async function rerun(req, res) {
  res.status(202).json(await analysisService.rerun(req.user, req.valid.params.id, meta(req)))
}

export async function history(req, res) {
  res.json(await analysisService.history(req.user, req.valid.params.id))
}

export async function comment(req, res) {
  res.json(await analysisService.getComment(req.user, req.valid.params.id, req.valid.query.tone))
}
