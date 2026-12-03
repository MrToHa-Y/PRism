import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as analysesApi from "@/api/analyses.js"
import AnalysisReportPage from "@/pages/app/AnalysisReportPage.jsx"
import { CONTRIBUTOR, REPORT } from "./fixtures/analysis.js"
import { makeAuth, renderWithProviders, USER } from "./renderWithProviders.jsx"

vi.mock("@/api/analyses.js", () => ({
  getAnalysis: vi.fn(),
  decideAnalysis: vi.fn(),
  deleteAnalysis: vi.fn(),
  rerunAnalysis: vi.fn(),
  getHistory: vi.fn(),
  getComment: vi.fn(),
  createStreamTicket: vi.fn(),
  analysisEventsUrl: vi.fn()
}))

vi.mock("@/api/contributors.js", () => ({
  getContributor: vi.fn(async () => CONTRIBUTOR)
}))

function setup() {
  const user = userEvent.setup()
  const view = renderWithProviders(
    [
      { path: "/app/analyses/:id", element: <AnalysisReportPage /> },
      { path: "/app/analyses", element: <p>Входящие</p> }
    ],
    { initialEntries: ["/app/analyses/7"], auth: makeAuth({ user: USER }) }
  )
  return { user, ...view }
}

describe("AnalysisReportPage", () => {
  beforeEach(() => {
    vi.mocked(analysesApi.getAnalysis).mockResolvedValue(REPORT)
    vi.mocked(analysesApi.getHistory).mockResolvedValue([
      {
        id: 7,
        headSha: REPORT.headSha,
        score: 78,
        categoryPoints: REPORT.categoryPoints,
        createdAt: REPORT.createdAt
      }
    ])
    vi.mocked(analysesApi.getComment).mockResolvedValue({
      tone: "neutral",
      text: "Спасибо за вклад"
    })
    vi.mocked(analysesApi.decideAnalysis).mockImplementation(async (id, body) => ({
      ...REPORT,
      decision: body.decision
    }))
  })

  it("shows the score and the verdict as a word with an icon", async () => {
    setup()
    expect(await screen.findByRole("heading", { name: REPORT.title })).toBeInTheDocument()
    const scoreCard = screen.getByRole("complementary", { name: "Скор и решение" })
    expect(within(scoreCard).getAllByText("78").length).toBeGreaterThan(0)
    const verdict = within(scoreCard).getAllByText("SLOP")[0].closest("span")
    expect(verdict.parentElement.querySelector("svg")).not.toBeNull()
    expect(within(scoreCard).getByText("Распался на спектр")).toBeInTheDocument()
  })

  it("lists signals with evidence and the LLM card", async () => {
    setup()
    expect(await screen.findByText("Почему 78 баллов")).toBeInTheDocument()
    expect(screen.getAllByText("AUTHOR_PR_BURST").length).toBeGreaterThan(0)
    expect(
      screen.getAllByText("17 PR в 14 репозиториях за сутки (порог 10)").length
    ).toBeGreaterThan(0)
    expect(screen.getByText("Второе мнение LLM")).toBeInTheDocument()
    expect(screen.getAllByText(/обещает исправление утечки памяти/).length).toBeGreaterThan(0)
  })

  it("sends PATCH with the decision", async () => {
    const { user } = setup()
    const button = await screen.findByRole("button", { name: /Ложное срабатывание/ })
    await user.click(button)
    await waitFor(() =>
      expect(analysesApi.decideAnalysis).toHaveBeenCalledWith("7", {
        decision: "FALSE_POSITIVE",
        notes: null
      })
    )
    expect(await screen.findByText("Решение записано")).toBeInTheDocument()
  })

  it("shows 404 for a missing analysis", async () => {
    vi.mocked(analysesApi.getAnalysis).mockRejectedValue(
      Object.assign(new Error("Не найдено"), { status: 404, code: "NOT_FOUND" })
    )
    setup()
    expect(await screen.findByText(/404/)).toBeInTheDocument()
  })
})
