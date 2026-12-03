import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as analysesApi from "@/api/analyses.js"
import * as statsApi from "@/api/stats.js"
import DashboardPage from "@/pages/app/DashboardPage.jsx"
import { listPage } from "./fixtures/analysis.js"
import { makeAuth, renderWithProviders, USER } from "./renderWithProviders.jsx"

vi.mock("@/api/analyses.js", () => ({ listAnalyses: vi.fn() }))
vi.mock("@/api/repositories.js", () => ({ listRepositories: vi.fn(async () => listPage([])) }))
vi.mock("@/api/stats.js", () => ({ getOverview: vi.fn(), getTrends: vi.fn() }))

const OVERVIEW = {
  total: 287,
  verdicts: { CLEAN: 180, REVIEW: 41, SLOP: 66 },
  slopShare: 0.23,
  decisions: { PENDING: 12, CONFIRMED_SLOP: 122, FALSE_POSITIVE: 12, ACCEPTED: 0 },
  pendingReview: 12,
  falsePositiveRate: 0.09,
  medianDurationMs: 40,
  inProgress: 0,
  avgCategoryPoints: {
    author: 8,
    description: 6,
    commits: 2,
    diff: 3,
    branch: 1,
    traces: 1,
    llm: 1
  },
  topSignals: [{ ruleId: 9, code: "DESC_NO_ISSUE", category: "description", count: 40 }],
  previous: { total: 250, slopShare: 0.2, falsePositiveRate: 0.1 }
}

function setup(path = "/app") {
  const user = userEvent.setup()
  const view = renderWithProviders([{ path: "/app", element: <DashboardPage /> }], {
    initialEntries: [path],
    auth: makeAuth({ user: USER })
  })
  return { user, ...view }
}

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.mocked(statsApi.getOverview).mockResolvedValue(OVERVIEW)
    vi.mocked(statsApi.getTrends).mockResolvedValue([
      { date: "2026-12-01", CLEAN: 2, REVIEW: 1, SLOP: 0 },
      { date: "2026-12-02", CLEAN: 6, REVIEW: 2, SLOP: 4 }
    ])
    vi.mocked(analysesApi.listAnalyses).mockResolvedValue(listPage([], { total: 287 }))
  })

  it("shows KPI for 30 days by default and switches the period", async () => {
    const { user } = setup()
    expect(await screen.findByText("Ждут решения")).toBeInTheDocument()
    expect(statsApi.getOverview).toHaveBeenCalledWith({ days: 30 }, expect.anything())
    expect(screen.getByText("DESC_NO_ISSUE")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Разобрать/ })).toHaveAttribute(
      "href",
      "/app/analyses?view=pending&decision=PENDING&verdict=REVIEW,SLOP&status=DONE"
    )
    await user.click(screen.getByRole("radio", { name: "90 дней" }))
    await waitFor(() =>
      expect(statsApi.getOverview).toHaveBeenCalledWith({ days: 90 }, expect.anything())
    )
  })

  it("shows the first-run empty state", async () => {
    vi.mocked(analysesApi.listAnalyses).mockResolvedValue(listPage([], { total: 0 }))
    setup()
    expect(await screen.findByText("Пока ни одного анализа")).toBeInTheDocument()
  })
})
