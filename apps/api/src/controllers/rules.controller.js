import * as ruleService from "../services/rule.service.js"

export async function list(_req, res) {
  res.json(await ruleService.listRules())
}

export async function getById(req, res) {
  res.json(await ruleService.getRule(req.valid.params.id))
}

export async function update(req, res) {
  res.json(
    await ruleService.updateRule(req.user, req.valid.params.id, req.valid.body, {
      requestId: req.id
    })
  )
}
