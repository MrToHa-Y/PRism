import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as rulesApi from "@/api/rules.js"
import { SimulationPanel } from "@/features/rules/SimulationPanel.jsx"
import AdminRulesPage, { draftChanges, simulationBody } from "@/pages/admin/AdminRulesPage.jsx"
import { ADMIN, makeAuth, renderWithProviders } from "./renderWithProviders.jsx"

vi.mock("@/api/rules.js", () => ({
  listRules: vi.fn(),
  simulateRules: vi.fn(),
  updateRule: vi.fn()
}))
vi.mock("@/api/stats.js", () => ({ getRulesPrecision: vi.fn(async () => []) }))
vi.mock("@/api/audit.js", () => ({
  listAudit: vi.fn(async () => ({ data: [], meta: { total: 0 } }))
}))

const RESULT = {
  sampleSize: 287,
  before: { CLEAN: 165, REVIEW: 56, SLOP: 66 },
  after: { CLEAN: 159, REVIEW: 54, SLOP: 74 },
  changed: 14,
  falsePositivesResolved: 3,
  truePositivesLost: 0,
  changes: [
    {
      id: 42,
      prKey: "openfield/tinyparse#427",
      title: "Fix critical memory leak in parser module",
      before: { score: 58, verdict: "REVIEW" },
      after: { score: 62, verdict: "SLOP" }
    }
  ]
}

const RULES = [
  {
    id: 7,
    code: "DESC_LLM_PHRASES",
    name: "Характерные фразы LLM",
    category: "description",
    description: "",
    howToAvoid: "",
    exampleEvidence: "",
    weight: 10,
    enabled: true,
    params: {},
    updatedAt: "2026-11-28T10:00:00.000Z"
  },
  {
    id: 1,
    code: "AUTHOR_NEW_ACCOUNT",
    name: "Новый аккаунт",
    category: "author",
    description: "",
    howToAvoid: "",
    exampleEvidence: "",
    weight: 15,
    enabled: true,
    params: {},
    updatedAt: "2026-11-20T10:00:00.000Z"
  }
]

function renderPanel(props) {
  return renderWithProviders([{ path: "/", element: <SimulationPanel {...props} /> }])
}

describe("SimulationPanel", () => {
  it("подсказывает, что делать, пока веса не менялись", () => {
    renderPanel({ hasChanges: false })
    expect(screen.getByText(/Измените вес правила/)).toBeInTheDocument()
  })

  it("показывает распределение до и после и число изменений из ответа", () => {
    renderPanel({ hasChanges: true, result: RESULT })
    expect(
      screen.getByRole("img", { name: "Сейчас: CLEAN 165, REVIEW 56, SLOP 66" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("img", { name: "После: CLEAN 159, REVIEW 54, SLOP 74" })
    ).toBeInTheDocument()
    const summary = screen.getByText(/Сменят вердикт/).textContent
    expect(summary).toMatch(/1 PR/)
    expect(summary).toMatch(/скор изменится у 14/)
    expect(screen.getByText(/из 287/)).toBeInTheDocument()
    const link = screen.getByRole("link", { name: /openfield\/tinyparse#427/ })
    expect(link).toHaveAttribute("href", "/app/analyses/42")
    expect(within(link).getByText("58 → 62")).toBeInTheDocument()
  })
})

describe("AdminRulesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rulesApi.listRules.mockResolvedValue(RULES)
    rulesApi.simulateRules.mockResolvedValue(RESULT)
    rulesApi.updateRule.mockImplementation(async (id, body) => ({
      ...RULES.find((rule) => rule.id === id),
      ...body
    }))
  })

  it("собирает тело симуляции только из изменённых правил", () => {
    const changes = draftChanges(RULES, {
      DESC_LLM_PHRASES: { weight: 12 },
      AUTHOR_NEW_ACCOUNT: { weight: 15, enabled: false }
    })
    expect(simulationBody(changes)).toEqual({
      weights: { DESC_LLM_PHRASES: 12 },
      enabled: { AUTHOR_NEW_ACCOUNT: false },
      days: 30
    })
  })

  it("после изменения веса запускает симуляцию и применяет веса через PATCH", async () => {
    const user = userEvent.setup()
    renderWithProviders([{ path: "/admin/rules", element: <AdminRulesPage /> }], {
      initialEntries: ["/admin/rules"],
      auth: makeAuth({ user: ADMIN })
    })
    const slider = await screen.findByLabelText("Вес правила DESC_LLM_PHRASES")
    fireEvent.change(slider, { target: { value: "12" } })
    await waitFor(() =>
      expect(rulesApi.simulateRules).toHaveBeenCalledWith(
        { weights: { DESC_LLM_PHRASES: 12 }, days: 30 },
        expect.anything()
      )
    )
    expect(await screen.findByText(/из 287/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Применить" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Применить" }))
    await waitFor(() => expect(rulesApi.updateRule).toHaveBeenCalledWith(7, { weight: 12 }))
  })
})
