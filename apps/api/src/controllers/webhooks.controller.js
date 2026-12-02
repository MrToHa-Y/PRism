import { env } from "../config/env.js"
import { verifySignature } from "../integrations/github/webhook-verify.js"
import {
  claimDelivery,
  handleEvent,
  logDelivery,
  releaseDelivery
} from "../services/webhook.service.js"
import { badRequest, unauthorized } from "../utils/HttpError.js"

function parsePayload(raw) {
  try {
    return JSON.parse(raw.toString("utf8"))
  } catch {
    throw badRequest("INVALID_JSON", "Тело вебхука — не JSON")
  }
}

export async function receive(req, res) {
  const raw = Buffer.isBuffer(req.body) ? req.body : null
  const deliveryId = req.get("x-github-delivery") ?? null
  const event = req.get("x-github-event") ?? null
  if (!raw) {
    throw badRequest("VALIDATION_ERROR", "Ожидается тело с Content-Type: application/json")
  }
  if (!verifySignature(raw, req.get("x-hub-signature-256"), env.GITHUB_WEBHOOK_SECRET)) {
    await logDelivery({ deliveryId, event, result: "invalid_signature", status: 401 }, req.id)
    throw unauthorized("INVALID_SIGNATURE", "Подпись вебхука не совпадает")
  }
  if (!deliveryId || !event) {
    throw badRequest("VALIDATION_ERROR", "Нет заголовков X-GitHub-Delivery или X-GitHub-Event")
  }
  const payload = parsePayload(raw)
  if (!(await claimDelivery(deliveryId))) {
    await logDelivery(
      {
        deliveryId,
        event,
        action: payload.action ?? null,
        result: "duplicate",
        status: 200
      },
      req.id
    )
    res.json({ duplicate: true })
    return
  }
  let outcome
  try {
    outcome = await handleEvent({ event, deliveryId, payload, requestId: req.id })
  } catch (error) {
    await releaseDelivery(deliveryId)
    throw error
  }
  res.status(outcome.status).json(outcome.body)
}
