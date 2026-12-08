import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client.js"
import { AuthProvider, RESTORE_RETRY_DELAYS_MS } from "@/auth/AuthProvider.jsx"
import { FullScreenLoader } from "@/components/layout/FullScreenLoader.jsx"
import { ConfigContext } from "@/config/ConfigProvider.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { makeConfig } from "./renderWithProviders.jsx"

const refreshSession = vi.hoisted(() => vi.fn())

vi.mock("@/api/client.js", async (importOriginal) => ({
  ...(await importOriginal()),
  refreshSession
}))

const outage = () => new ApiError({ status: 0, code: "NETWORK_ERROR" })
const session = { accessToken: "token", user: { id: 1, name: "Maintainer", role: "USER" } }

function Status() {
  const { status } = useAuth()
  return (
    <>
      <p data-testid="status">{status}</p>
      {status === "loading" ? <FullScreenLoader /> : null}
    </>
  )
}

function renderAuth() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfigContext.Provider value={makeConfig()}>
        <AuthProvider>
          <Status />
        </AuthProvider>
      </ConfigContext.Provider>
    </QueryClientProvider>
  )
}

const status = () => screen.getByTestId("status").textContent

async function advance(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe("AuthProvider session restore", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    refreshSession.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("waits for a restarting server instead of showing a signed-in user as a guest", async () => {
    refreshSession
      .mockRejectedValueOnce(outage())
      .mockRejectedValueOnce(outage())
      .mockResolvedValueOnce(session)
    renderAuth()

    await advance(0)
    expect(status()).toBe("loading")
    expect(screen.getByText("Сервер PRism не отвечает")).toBeInTheDocument()
    await advance(RESTORE_RETRY_DELAYS_MS[0])
    expect(status()).toBe("loading")
    await advance(RESTORE_RETRY_DELAYS_MS[1])

    expect(status()).toBe("authenticated")
    expect(refreshSession).toHaveBeenCalledTimes(3)
    expect(screen.queryByText("Сервер PRism не отвечает")).not.toBeInTheDocument()
  })

  it("shows a plain loader without the outage message while the server answers", async () => {
    refreshSession.mockReturnValueOnce(new Promise(() => {}))
    renderAuth()

    await advance(0)

    expect(status()).toBe("loading")
    expect(screen.queryByText("Сервер PRism не отвечает")).not.toBeInTheDocument()
  })

  it("becomes a guest at once when the server answers without a session", async () => {
    refreshSession.mockResolvedValueOnce(null)
    renderAuth()

    await advance(0)

    expect(status()).toBe("guest")
  })

  it("gives up and shows the guest view when the server stays down", async () => {
    refreshSession.mockRejectedValue(outage())
    renderAuth()

    await advance(RESTORE_RETRY_DELAYS_MS.reduce((sum, ms) => sum + ms, 0))

    expect(status()).toBe("guest")
    expect(refreshSession).toHaveBeenCalledTimes(RESTORE_RETRY_DELAYS_MS.length + 1)
  })
})
