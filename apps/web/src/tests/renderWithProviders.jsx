import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { vi } from "vitest"
import { AuthContext } from "@/auth/AuthProvider.jsx"
import { ToastProvider } from "@/components/ui/ToastProvider.jsx"
import { ConfigContext } from "@/config/ConfigProvider.jsx"

export const USER = {
  id: 1,
  email: "maintainer@prism.local",
  name: "Demo Maintainer",
  role: "USER"
}
export const ADMIN = { id: 2, email: "admin@prism.local", name: "Admin", role: "ADMIN" }

export function makeAuth(overrides = {}) {
  const user = overrides.user === undefined ? null : overrides.user
  return {
    status: user ? "authenticated" : "guest",
    user,
    expired: false,
    isAdmin: user?.role === "ADMIN",
    login: vi.fn(),
    demoLogin: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    ...overrides
  }
}

const FLAGS = {
  AUTH_REFRESH: true,
  GITHUB_APP: false,
  QUEUE_ENABLED: false,
  LLM_ENABLED: false,
  CHECK_RUNS: false,
  METRICS_ENABLED: false,
  DEMO_MODE: false
}

export function makeConfig({ flags = {}, ...overrides } = {}) {
  return {
    config: null,
    githubMode: "fixtures",
    version: "0.1.0",
    demoMode: false,
    appSlug: null,
    isLoading: false,
    error: null,
    ...overrides,
    flags: { ...FLAGS, ...flags }
  }
}

export function renderWithProviders(
  routes,
  { initialEntries = ["/"], auth = makeAuth(), config = makeConfig() } = {}
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  })
  const router = createMemoryRouter(routes, { initialEntries })
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ConfigContext.Provider value={config}>
        <AuthContext.Provider value={auth}>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </AuthContext.Provider>
      </ConfigContext.Provider>
    </QueryClientProvider>
  )
  return { ...result, router, queryClient, auth }
}
