import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const compose = ["compose", "-f", "infra/docker-compose.demo.yml"]
const mode = process.argv[2] ?? "up"
const args =
  mode === "down" ? [...compose, "down", "-v"] : [...compose, "up", "--build", "-d", "--wait"]

const result = spawnSync("docker", args, {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32"
})

if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

if (mode !== "down") {
  console.log(
    "\nPRism: http://localhost:8080 · admin@prism.local / Admin12345! · maintainer@prism.local / Demo12345!"
  )
}
