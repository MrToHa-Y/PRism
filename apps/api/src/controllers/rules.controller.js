import * as ruleService from "../services/rule.service.js"
import { simulate as runSimulation } from "../services/simulation.service.js"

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

export async function simulate(req, res) {
  res.json(await runSimulation(req.valid.body))
}
