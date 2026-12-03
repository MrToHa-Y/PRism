import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"

const PR5 = { author: 30, description: 23, commits: 5, diff: 10, branch: 5, traces: 0, llm: 5 }

describe("SpectrumBar", () => {
  it("draws one segment per non-zero category, width = points / 100", () => {
    const { container } = render(
      <SpectrumBar score={78} categoryPoints={PR5} withTooltip={false} />
    )
    const segments = [...container.querySelectorAll("[data-category]")]
    expect(segments.map((segment) => segment.dataset.category)).toEqual([
      "author",
      "description",
      "commits",
      "diff",
      "branch",
      "llm"
    ])
    expect(segments.map((segment) => segment.style.width)).toEqual([
      "30%",
      "23%",
      "5%",
      "10%",
      "5%",
      "5%"
    ])
    expect(segments[0].style.background).toBe("var(--spectrum-author)")
  })

  it("shows the score number on the right", () => {
    render(<SpectrumBar score={78} categoryPoints={PR5} withTooltip={false} />)
    expect(screen.getByText("78")).toBeInTheDocument()
    expect(screen.getByRole("img")).toHaveAccessibleName(expect.stringContaining("Автор 30"))
  })

  it("draws a clean ray when the score is 0", () => {
    const { container } = render(<SpectrumBar score={0} categoryPoints={{}} withTooltip={false} />)
    expect(screen.getByTestId("spectrum-clean")).toBeInTheDocument()
    expect(container.querySelectorAll("[data-category]")).toHaveLength(0)
    expect(screen.getByRole("img")).toHaveAccessibleName("Скор 0: чистый луч")
  })

  it("hides the score when asked", () => {
    render(
      <SpectrumBar
        score={41}
        categoryPoints={{ description: 18 }}
        showScore={false}
        withTooltip={false}
      />
    )
    expect(screen.queryByText("41")).not.toBeInTheDocument()
  })
})
