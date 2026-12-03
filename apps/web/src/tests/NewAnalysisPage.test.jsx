import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as analysesApi from "@/api/analyses.js"
import { ApiError } from "@/api/client.js"
import NewAnalysisPage, { createErrorMessage } from "@/pages/app/NewAnalysisPage.jsx"
import { listPage, REPORT } from "./fixtures/analysis.js"
import { makeAuth, renderWithProviders, USER } from "./renderWithProviders.jsx"

vi.mock("@/api/analyses.js", () => ({
  listAnalyses: vi.fn(),
  createAnalysis: vi.fn(),
  createStreamTicket: vi.fn(),
  analysisEventsUrl: vi.fn()
}))

function setup() {
  const user = userEvent.setup()
  const view = renderWithProviders(
    [
      { path: "/app/analyses/new", element: <NewAnalysisPage /> },
      { path: "/app/analyses/:id", element: <p>Отчёт открыт</p> }
    ],
    { initialEntries: ["/app/analyses/new"], auth: makeAuth({ user: USER }) }
  )
  return { user, ...view }
}

describe("NewAnalysisPage", () => {
  beforeEach(() => {
    vi.mocked(analysesApi.listAnalyses).mockResolvedValue(listPage([]))
  })

  it("recognizes the PR link and opens the report after the light pass", async () => {
    vi.mocked(analysesApi.createAnalysis).mockResolvedValue(REPORT)
    const { user } = setup()
    await user.type(screen.getByLabelText("Ссылка на пул-реквест"), REPORT.prUrl)
    expect(screen.getByText("openfield/tinyparse · PR #427")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Анализировать" }))
    expect(analysesApi.createAnalysis).toHaveBeenCalledWith({ prUrl: REPORT.prUrl })
    expect(await screen.findByText("201 · DONE")).toBeInTheDocument()
    expect(await screen.findByText("Отчёт открыт", {}, { timeout: 4000 })).toBeInTheDocument()
  })

  it("links to the existing report on 409", async () => {
    vi.mocked(analysesApi.createAnalysis).mockRejectedValue(
      new ApiError({
        status: 409,
        code: "ANALYSIS_EXISTS",
        message: "Анализ уже существует",
        details: [{ path: "prUrl", message: "Анализ уже существует", analysisId: 7 }]
      })
    )
    const { user, router } = setup()
    await user.type(screen.getByLabelText("Ссылка на пул-реквест"), REPORT.prUrl)
    await user.click(screen.getByRole("button", { name: "Анализировать" }))
    expect(await screen.findByText("Этот коммит уже проанализирован")).toBeInTheDocument()
    await user.click(screen.getByRole("link", { name: "Открыть отчёт" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/app/analyses/7"))
  })

  it("maps server errors to the texts from the brief", () => {
    expect(createErrorMessage({ status: 400 })).toBe("Это не ссылка на пул-реквест")
    expect(createErrorMessage({ status: 404 })).toBe("PR не найден или репозиторий приватный")
    expect(
      createErrorMessage({ status: 429, code: "GITHUB_RATE_LIMITED", retryAfter: 720 })
    ).toMatch("~12 мин")
  })
})
