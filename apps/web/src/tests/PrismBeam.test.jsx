import { rayThickness, spreadAngle } from "@prism/shared"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { BEAM_SIZES, computeRays, PrismBeam, rayColor } from "@/components/prism/PrismBeam.jsx"

const PR5 = { author: 30, description: 23, commits: 5, diff: 10, branch: 5, traces: 0, llm: 5 }

function renderBeam(props = {}) {
  return render(
    <PrismBeam
      score={78}
      verdict="SLOP"
      categoryPoints={PR5}
      prKey="openfield/tinyparse #427"
      sha="2d482763af30ef4fcdfd27052a48260d4819d7e5"
      {...props}
    />
  )
}

function rays(container) {
  return [...container.querySelectorAll("g[data-category]")]
}

describe("PrismBeam", () => {
  it("draws seven rays in spectrum order from top to bottom", () => {
    const { container } = renderBeam()
    expect(rays(container).map((ray) => ray.dataset.category)).toEqual([
      "llm",
      "traces",
      "branch",
      "diff",
      "commits",
      "description",
      "author"
    ])
  })

  it("makes ray thickness follow the points", () => {
    const { container } = renderBeam()
    const byCategory = Object.fromEntries(
      rays(container).map((ray) => [ray.dataset.category, ray.querySelector("[data-thickness]")])
    )
    expect(Number(byCategory.author.dataset.thickness)).toBe(rayThickness(30))
    expect(Number(byCategory.description.dataset.thickness)).toBe(13)
    expect(Number(byCategory.commits.dataset.thickness)).toBe(4)
  })

  it("draws a 1 px dashed line for a category with 0 points", () => {
    const { container } = renderBeam()
    const traces = container.querySelector('g[data-category="traces"] [data-thickness]')
    expect(traces.dataset.dashed).toBe("true")
    expect(traces).toHaveAttribute("stroke-dasharray")
    expect(traces).toHaveAttribute("stroke-width", "1")
    const author = container.querySelector('g[data-category="author"] [data-thickness]')
    expect(author.dataset.dashed).toBe("false")
  })

  it("spreads the fan by the brief formula", () => {
    const layout = BEAM_SIZES.report
    const computed = computeRays(78, PR5, layout)
    expect(computed[0].angle).toBeCloseTo(-spreadAngle(78))
    expect(computed[6].angle).toBeCloseTo(spreadAngle(78))
    expect(computed.every((ray) => ray.end.x === layout.rayEnd)).toBe(true)
    const labels = computed.map((ray) => ray.labelY)
    labels
      .slice(1)
      .forEach((y, index) => expect(y - labels[index]).toBeGreaterThanOrEqual(layout.gap - 0.01))
  })

  it("mixes rays with white below score 30", () => {
    expect(rayColor("diff", 78)).toBe("var(--spectrum-diff)")
    expect(rayColor("diff", 15)).toBe("color-mix(in oklch, var(--spectrum-diff) 50%, white)")
  })

  it("describes the score and every category for screen readers", () => {
    renderBeam()
    const image = screen.getByRole("img", { name: "Призма PRism: скор 78" })
    expect(image).toHaveAccessibleDescription(
      expect.stringContaining("Скор 78 из 100, вердикт SLOP.")
    )
    expect(image).toHaveAccessibleDescription(
      expect.stringContaining("Автор — 30 баллов, Описание — 23 балла, Коммиты — 5 баллов")
    )
    expect(image).toHaveAccessibleDescription(expect.stringContaining("Следы ИИ — 0 баллов"))
  })

  it("calls back on hover, focus and click and names each ray", () => {
    const onHover = vi.fn()
    const onClick = vi.fn()
    renderBeam({
      onCategoryHover: onHover,
      onCategoryClick: onClick,
      signalCounts: { description: 3 }
    })
    expect(
      screen.getByRole("group", { name: "Призма PRism: скор 78" })
    ).toHaveAccessibleDescription(expect.stringContaining("вердикт SLOP"))
    const ray = screen.getByRole("button", { name: "Описание: 23 балла, 3 сигнала" })
    expect(ray).toHaveAttribute("tabindex", "0")
    fireEvent.mouseEnter(ray)
    expect(onHover).toHaveBeenLastCalledWith("description")
    fireEvent.mouseLeave(ray)
    expect(onHover).toHaveBeenLastCalledWith(null)
    fireEvent.focus(screen.getByRole("button", { name: /^Автор/ }))
    expect(onHover).toHaveBeenLastCalledWith("author")
    fireEvent.click(ray)
    expect(onClick).toHaveBeenCalledWith("description")
    fireEvent.keyDown(ray, { key: "Enter" })
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it("dims the other rays when a category is active", () => {
    const { container } = renderBeam({ activeCategory: "author" })
    const muted = rays(container).filter((ray) => ray.getAttribute("class").includes("rayMuted"))
    expect(muted).toHaveLength(6)
  })

  it("shows the score and verdict under the prism", () => {
    renderBeam()
    expect(screen.getByText("78")).toBeInTheDocument()
    expect(screen.getByText("SLOP")).toBeInTheDocument()
    expect(screen.getByText("2d48276")).toBeInTheDocument()
  })

  it("renders loading without a fan", () => {
    const { container } = renderBeam({ state: "loading", stageLabel: "Правила · 12 из 20" })
    expect(rays(container)).toHaveLength(0)
    expect(screen.getByText("Анализируем…")).toBeInTheDocument()
    expect(screen.getByText("Правила · 12 из 20")).toBeInTheDocument()
  })

  it("renders failed with a retry", () => {
    const onRetry = vi.fn()
    const { container } = renderBeam({
      state: "failed",
      errorMessage: "GitHub API вернул 404",
      onRetry
    })
    expect(rays(container)).toHaveLength(0)
    expect(screen.getByText("Анализ не удался")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Повторить" }))
    expect(onRetry).toHaveBeenCalled()
  })
})
