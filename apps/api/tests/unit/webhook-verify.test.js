import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"
import { signPayload, verifySignature } from "../../src/integrations/github/webhook-verify.js"

const SECRET = "It's a Secret to Everybody"
const BODY = Buffer.from("Hello, World!")
const GITHUB_EXAMPLE = "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17"

describe("verifySignature", () => {
  it("эталон из документации GitHub совпадает", () => {
    expect(signPayload(BODY, SECRET)).toBe(GITHUB_EXAMPLE)
    expect(verifySignature(BODY, GITHUB_EXAMPLE, SECRET)).toBe(true)
  })

  it("верная подпись для Buffer и строки", () => {
    const body = JSON.stringify({ action: "opened", number: 421 })
    const header = `sha256=${createHmac("sha256", "s3cret").update(body).digest("hex")}`
    expect(verifySignature(Buffer.from(body), header, "s3cret")).toBe(true)
    expect(verifySignature(body, header, "s3cret")).toBe(true)
  })

  it("неверная подпись, другой секрет, изменённое тело", () => {
    expect(verifySignature(BODY, `sha256=${"0".repeat(64)}`, SECRET)).toBe(false)
    expect(verifySignature(BODY, GITHUB_EXAMPLE, "other-secret")).toBe(false)
    expect(verifySignature(Buffer.from("Hello, World?"), GITHUB_EXAMPLE, SECRET)).toBe(false)
  })

  it("отсутствующая подпись и подпись без префикса sha256=", () => {
    expect(verifySignature(BODY, undefined, SECRET)).toBe(false)
    expect(verifySignature(BODY, "", SECRET)).toBe(false)
    expect(verifySignature(BODY, GITHUB_EXAMPLE.slice(7), SECRET)).toBe(false)
    expect(verifySignature(BODY, GITHUB_EXAMPLE.replace("sha256=", "sha1="), SECRET)).toBe(false)
  })

  it("подпись другой длины не роняет timingSafeEqual", () => {
    expect(verifySignature(BODY, `${GITHUB_EXAMPLE}00`, SECRET)).toBe(false)
    expect(verifySignature(BODY, "sha256=abc", SECRET)).toBe(false)
  })

  it("пустой секрет или тело не того типа — всегда false", () => {
    expect(verifySignature(BODY, GITHUB_EXAMPLE, "")).toBe(false)
    expect(verifySignature(BODY, GITHUB_EXAMPLE, undefined)).toBe(false)
    expect(verifySignature({ hello: "world" }, GITHUB_EXAMPLE, SECRET)).toBe(false)
  })
})
