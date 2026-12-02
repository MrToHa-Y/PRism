import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url")
}

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex")
}

export function hmacSha256(secret, data) {
  return createHmac("sha256", secret).update(data).digest("hex")
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false
  }
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}
