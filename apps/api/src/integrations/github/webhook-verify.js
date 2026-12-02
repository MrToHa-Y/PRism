import { createHmac, timingSafeEqual } from "node:crypto"

const PREFIX = "sha256="

export function signPayload(rawBody, secret) {
  return PREFIX + createHmac("sha256", secret).update(rawBody).digest("hex")
}

export function verifySignature(rawBody, header, secret) {
  if (!secret || typeof header !== "string" || !header.startsWith(PREFIX)) {
    return false
  }
  if (!Buffer.isBuffer(rawBody) && typeof rawBody !== "string") {
    return false
  }
  const received = Buffer.from(header)
  const computed = Buffer.from(signPayload(rawBody, secret))
  return received.length === computed.length && timingSafeEqual(received, computed)
}
