import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { qk } from "@/api/queryKeys.js"
import { listRules } from "@/api/rules.js"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { Reveal } from "@/components/ui/Reveal.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { RuleCard } from "@/features/rules/RuleCard.jsx"
import rules from "@/features/rules/Rules.module.css"
import { VerdictZones } from "@/features/rules/VerdictZones.jsx"
import { useHashScroll } from "@/hooks/useHashScroll.js"
import { categoryList } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { plural } from "@/lib/format.js"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./RulesCatalogPage.module.css"

const HEAVY = 15

export function groupRules(list = [], { categories = [], heavyOnly = false } = {}) {
  return categoryList()
    .map((meta) => {
      const items = list.filter(
        (rule) =>
          rule.category === meta.key &&
          (categories.length === 0 || categories.includes(meta.key)) &&
          (!heavyOnly || rule.weight >= HEAVY)
      )
      const total = list.filter((rule) => rule.category === meta.key)
      return {
        ...meta,
        items,
        count: total.length,
        maxPoints: total.reduce((sum, rule) => sum + (rule.enabled ? rule.weight : 0), 0)
      }
    })
    .filter((group) => group.count > 0)
}

export default function RulesCatalogPage() {
  const [categories, setCategories] = useState([])
  const [heavyOnly, setHeavyOnly] = useState(false)
  const query = useQuery({
    queryKey: qk.rules.list({ public: true }),
    queryFn: ({ signal }) => listRules({}, { signal }),
    staleTime: 5 * 60_000
  })
  const list = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data])
  const all = useMemo(() => groupRules(list), [list])
  const groups = useMemo(
    () => groupRules(list, { categories, heavyOnly }).filter((group) => group.items.length),
    [list, categories, heavyOnly]
  )
  useHashScroll(Boolean(query.data))
  const shown = groups.reduce((sum, group) => sum + group.items.length, 0)

  const toggle = (key) =>
    setCategories((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    )

  return (
    <div className={styles.page}>
      <PageTitle>Каталог правил</PageTitle>
      <header className={styles.header}>
        <p className="t-overline">Открытая методика</p>
        <h1 className="t-display-md">
          {list.length || 20} правил. <span className={styles.dim}>Ни одного секрета.</span>
        </h1>
        <p className={cx("t-body-lg", styles.lead)}>
          Каждое правило — детерминированная проверка с весом. Сила срабатывания от 0 до 1
          умножается на вес, баллы складываются. Ниже все правила, их веса и советы, как не попасть
          под каждое. LLM — только одно из правил и только добавляет баллы.
        </p>
      </header>

      <section className={cx("glass", styles.formula)} aria-labelledby="formula-title">
        <h2 id="formula-title" className="sr-only">
          Формула скора
        </h2>
        <p className={styles.formulaText}>
          score = min(100, Σ w<sub>i</sub> × s<sub>i</sub>)
        </p>
        <p className={cx("t-body-sm", styles.formulaHint)}>
          w — вес правила (0–30), s — сила срабатывания (0–1). Пороги вердиктов настраиваются у
          каждого репозитория, по умолчанию:
        </p>
        <VerdictZones />
        <dl className={styles.trust}>
          <div>
            <dt>VOUCHED</dt>
            <dd>За автора поручился администратор — сигналы категории «Автор» не учитываются</dd>
          </div>
          <div>
            <dt>DENOUNCED</dt>
            <dd>Автор заблокирован — скор любого его PR равен 100, вердикт SLOP</dd>
          </div>
        </dl>
      </section>

      <div className={styles.filters} role="group" aria-label="Фильтр правил">
        {all.map((group) => (
          <button
            key={group.key}
            type="button"
            className={cx(styles.chip, "ring")}
            aria-pressed={categories.includes(group.key)}
            style={{ "--cat": group.cssVar }}
            onClick={() => toggle(group.key)}
          >
            <CategoryGlyph category={group.key} size={14} />
            {group.label}
          </button>
        ))}
        <button
          type="button"
          className={cx(styles.chip, "ring")}
          aria-pressed={heavyOnly}
          onClick={() => setHeavyOnly((value) => !value)}
        >
          Только с весом ≥ {HEAVY}
        </button>
        <span className={cx("t-body-sm", styles.count)} aria-live="polite">
          {query.data ? `${shown} ${plural(shown, "правило", "правила", "правил")}` : ""}
        </span>
      </div>

      <div className={styles.layout}>
        <nav className={styles.nav} aria-label="Категории">
          <ul>
            {all.map((group) => (
              <li key={group.key}>
                <a href={`#cat-${group.key}`} className={styles.navLink}>
                  <CategoryGlyph category={group.key} size={16} />
                  <span>{group.label}</span>
                  <span className={styles.navCount}>{group.count}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.groups}>
          {query.error ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          ) : !query.data ? (
            <div className={rules.grid}>
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} height={220} radius="var(--radius-md)" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <p className={styles.empty}>Под выбранные фильтры правил нет</p>
          ) : (
            groups.map((group) => (
              <Reveal
                as="section"
                key={group.key}
                id={`cat-${group.key}`}
                className={rules.group}
                style={{ "--cat": group.cssVar }}
                aria-labelledby={`cat-title-${group.key}`}
              >
                <header className={rules.groupHead}>
                  <CategoryGlyph category={group.key} size={18} />
                  <h2 id={`cat-title-${group.key}`} className="t-h2">
                    {group.label}
                  </h2>
                  <span className={rules.groupMeta}>до {group.maxPoints} баллов</span>
                </header>
                <div className={rules.grid}>
                  {group.items.map((rule) => (
                    <RuleCard key={rule.code} rule={rule} />
                  ))}
                </div>
              </Reveal>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
