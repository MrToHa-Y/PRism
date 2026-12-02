import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    setupFiles: ["tests/setup.js"],
    globalSetup: ["tests/global-setup.js"],
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/analyzer/**", "src/services/**", "src/middleware/**"],
      exclude: ["src/docs/**", "src/config/**", "prisma/seed/**"],
      reporter: ["text", "html", "lcov"],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
        "src/analyzer/**": { lines: 90, functions: 90, branches: 90, statements: 90 }
      }
    }
  }
})
