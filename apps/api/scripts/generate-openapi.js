import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { buildOpenApiDocument } from "../src/docs/openapi.js"

const target = fileURLToPath(new URL("../openapi.json", import.meta.url))

try {
  const document = buildOpenApiDocument()
  writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`)
  console.log(`OpenAPI записан в ${target}: путей ${Object.keys(document.paths).length}`)
} catch (error) {
  console.error("Не удалось сгенерировать OpenAPI:", error)
  process.exitCode = 1
}
