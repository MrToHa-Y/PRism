import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import request from "supertest"
import app from "../../src/app.js"
import { signPayload } from "../../src/integrations/github/webhook-verify.js"

export const WEBHOOK_SECRET = "test-webhook-secret"

const FIXTURES = new URL("../../fixtures/webhooks/", import.meta.url)

export function webhookFixture(name) {
  return JSON.parse(readFileSync(new URL(`${name}.json`, FIXTURES), "utf8"))
}

export function sendWebhook(event, payload, options = {}) {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload)
  const deliveryId = "deliveryId" in options ? options.deliveryId : randomUUID()
  const req = request(app)
    .post("/api/webhooks/github")
    .set("Content-Type", options.contentType ?? "application/json")
  if (event) {
    req.set("X-GitHub-Event", event)
  }
  if (deliveryId !== null) {
    req.set("X-GitHub-Delivery", deliveryId)
  }
  const signature =
    options.signature === undefined
      ? signPayload(raw, options.secret ?? WEBHOOK_SECRET)
      : options.signature
  if (signature !== null) {
    req.set("X-Hub-Signature-256", signature)
  }
  return req.send(raw)
}
