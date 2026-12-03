import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

const src = fileURLToPath(new URL("./src", import.meta.url))
const interFiles = fileURLToPath(
  new URL("./files", import.meta.resolve("@fontsource-variable/inter/package.json"))
)

const PRELOAD_FONT = "inter-latin-wght-normal"

function preloadInter() {
  return {
    name: "prism-preload-inter",
    apply: "build",
    transformIndexHtml(html, context) {
      const asset = Object.keys(context.bundle ?? {}).find(
        (name) => name.includes(PRELOAD_FONT) && name.endsWith(".woff2")
      )
      if (!asset) {
        return html
      }
      return [
        {
          tag: "link",
          attrs: {
            rel: "preload",
            href: `/${asset}`,
            as: "font",
            type: "font/woff2",
            crossorigin: ""
          },
          injectTo: "head"
        }
      ]
    }
  }
}

export default defineConfig({
  plugins: [react(), preloadInter()],
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${src}/` },
      { find: /^@inter-files\//, replacement: `${interFiles}/` }
    ]
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_PROXY_TARGET ?? "http://localhost:3000",
        changeOrigin: true,
        configure(proxy) {
          proxy.on("proxyRes", (response) => {
            if (String(response.headers["content-type"] ?? "").startsWith("text/event-stream")) {
              response.headers["cache-control"] = "no-cache"
              response.headers["x-accel-buffering"] = "no"
            }
          })
        }
      }
    }
  },
  optimizeDeps: {
    include: ["recharts", "three"]
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three")) {
            return "three"
          }
          if (/node_modules[\\/](zod|@asteasolutions[\\/]zod-to-openapi)[\\/]/.test(id)) {
            return "zod"
          }
          return undefined
        }
      }
    }
  }
})
