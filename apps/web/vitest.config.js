import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"

const src = fileURLToPath(new URL("./src", import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@\//, replacement: `${src}/` }]
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/tests/setup.js"],
    css: { modules: { classNameStrategy: "non-scoped" } },
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{js,jsx}"],
      exclude: ["src/vendor/**", "src/tests/**", "src/main.jsx"]
    }
  }
})
