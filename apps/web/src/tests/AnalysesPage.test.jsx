import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as analysesApi from "@/api/analyses.js"
import AnalysesPage from "@/pages/app/AnalysesPage.jsx"
import { listPage, REPORT } from "./fixtures/analysis.js"
import { makeAuth, renderWithProviders, USER } from "./renderWithProviders.jsx"

vi.mock("@/api/analyses.js", () => ({
  listAnalyses: vi.fn(),
  decideAnalysis: vi.fn(),
  rerunAnalysis: vi.fn(),
  createInboxTicket: vi.fn(),
  inboxEventsUrl: vi.fn()
}))

vi.mock("@/api/repositories.js", () => ({
  listRepositories: vi.fn(async () => ({
    data: [{ id: 1, fullName: "openfield/tinyparse" }],
    meta: { total: 1 }
  }))
}))

const ROW = {
  id: REPORT.id,
  prKey: REPORT.prKey,
  title: REPORT.title,
  authorLogin: REPORT.authorLogin,
  status: "DONE",
  verdict: "SLOP",
  score: 78,
  categoryPoints: REPORT.categoryPoints,
  decision: "PENDING",
  createdAt: REPORT.createdAt
}

function setup(path = "/app/analyses") {
  const user = userEvent.setup()
  const view = renderWithProviders(
    [
      { path: "/app/analyses", element: <AnalysesPage /> },
      { path: "/app/analyses/:id", element: <p>Отчёт</p> }
    ],
    { initialEntries: [path], auth: makeAuth({ user: USER }) }
  )
  return { user, ...view }
}

function lastListCall() {
  const calls = vi
    .mocked(analysesApi.listAnalyses)
    .mock.calls.filter(([params]) => params.limit !== 1)
  return calls.at(-1)?.[0]
}

describe("AnalysesPage", () => {
  beforeEach(() => {
    vi.mocked(analysesApi.listAnalyses).mockImplementation(async () => listPage([ROW]))
    vi.mocked(analysesApi.decideAnalysis).mockResolvedValue({ ...ROW, decision: "CONFIRMED_SLOP" })
  })

  it("reads filters from the URL into the request", async () => {
    setup("/app/analyses?verdict=SLOP,REVIEW&minScore=60")
    expect(await screen.findByText(REPORT.title)).toBeInTheDocument()
    expect(lastListCall()).toMatchObject({
      verdict: ["SLOP", "REVIEW"],
      minScore: 60,
      sort: "createdAt",
      order: "desc",
      limit: 25
    })
  })

  it("writes a chosen filter to the URL and refetches", async () => {
    const { user, router } = setup()
    await screen.findByText(REPORT.title)
    await user.click(screen.getByRole("button", { name: /^Решение/ }))
    await user.click(await screen.findByRole("option", { name: "Подтверждено" }))
    await waitFor(() => expect(router.state.location.search).toContain("decision=CONFIRMED_SLOP"))
    await waitFor(() => expect(lastListCall()).toMatchObject({ decision: "CONFIRMED_SLOP" }))
  })

  it("shows the empty inbox state without filters", async () => {
    vi.mocked(analysesApi.listAnalyses).mockImplementation(async () => listPage([]))
    setup()
    expect(
      await screen.findByText("Входящие пусты — луч ещё не прошёл через призму")
    ).toBeInTheDocument()
  })

  it("offers to reset filters when nothing matches", async () => {
    vi.mocked(analysesApi.listAnalyses).mockImplementation(async () => listPage([]))
    const { user, router } = setup("/app/analyses?verdict=CLEAN")
    expect(await screen.findByText("Ничего не найдено")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Сбросить фильтры" }))
    await waitFor(() => expect(router.state.location.search).not.toContain("verdict"))
  })

  it("confirms slop from the keyboard with J and S", async () => {
    const { user } = setup()
    await screen.findByText(REPORT.title)
    await user.keyboard("j")
    await user.keyboard("s")
    await waitFor(() =>
      expect(analysesApi.decideAnalysis).toHaveBeenCalledWith(ROW.id, {
        decision: "CONFIRMED_SLOP"
      })
    )
  })
})
