import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { useParams } from "react-router"
import { getDemoAnalysis } from "@/api/demo.js"
import { qk } from "@/api/queryKeys.js"
import { PrismBeam } from "@/components/prism/PrismBeam.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { TraceBadge } from "@/components/ui/Badge.jsx"
import NotFoundPage from "../NotFoundPage.jsx"
import { PageTitle } from "../StubPage.jsx"
import styles from "./DemoReportPage.module.css"

export function countSignals(signals = []) {
  return signals.reduce((counts, signal) => {
    const category = signal.rule?.category
    if (signal.status === "TRIGGERED" && category) {
      counts[category] = (counts[category] ?? 0) + 1
    }
    return counts
  }, {})
}

export default function DemoReportPage() {
  const { id } = useParams()
  const [activeCategory, setActiveCategory] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const query = useQuery({
    queryKey: qk.demo.detail(id),
    queryFn: ({ signal }) => getDemoAnalysis(id, { signal }),
    staleTime: 60_000
  })
  const analysis = query.data
  const signalCounts = useMemo(() => countSignals(analysis?.signals), [analysis?.signals])

  if (query.error?.status === 404 || query.error?.status === 400) {
    return <NotFoundPage />
  }

  return (
    <div className={styles.page}>
      <PageTitle>{analysis ? analysis.prKey : "Демо-отчёт"}</PageTitle>
      <header className={styles.header}>
        <p className={styles.overline}>Демо-отчёт · эталонный PR</p>
        {analysis ? (
          <>
            <h1 className={styles.title}>{analysis.title}</h1>
            <p className={styles.meta}>
              <span className={styles.mono}>{analysis.prKey}</span>
              <span aria-hidden="true">·</span>
              <span className={styles.mono}>{analysis.authorLogin}</span>
            </p>
          </>
        ) : (
          <>
            <Skeleton width="60%" height={34} radius="var(--radius-sm)" />
            <Skeleton width={240} height={14} />
          </>
        )}
      </header>
      <section className={styles.card} aria-label="Призма">
        {query.error ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PrismBeam
            state={analysis ? "done" : "loading"}
            stageLabel="Загружаем отчёт"
            score={analysis?.score}
            verdict={analysis?.verdict}
            categoryPoints={analysis?.categoryPoints}
            signalCounts={signalCounts}
            prKey={analysis?.prKey?.replace("#", " #")}
            sha={analysis?.headSha}
            activeCategory={activeCategory}
            selectedCategory={selectedCategory}
            onCategoryHover={setActiveCategory}
            onCategoryClick={(category) =>
              setSelectedCategory((current) => (current === category ? null : category))
            }
            footer={analysis?.aiTraces?.map((tool) => (
              <TraceBadge key={tool} tool={tool} size="sm" />
            ))}
          />
        )}
      </section>
      <p className={styles.note}>
        Список сигналов, мнение LLM и история PR появятся в полной версии отчёта.
      </p>
    </div>
  )
}
