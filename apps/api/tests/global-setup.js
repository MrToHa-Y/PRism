import { execSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { assertTestDatabase, TEST_DATABASE_URL, TEST_ENV } from "./test-env.js"

const apiRoot = fileURLToPath(new URL("..", import.meta.url))

export default function setup() {
  assertTestDatabase(TEST_DATABASE_URL)
  execSync("npx prisma migrate deploy", {
    cwd: apiRoot,
    stdio: "pipe",
    env: { ...process.env, ...TEST_ENV }
  })
}
