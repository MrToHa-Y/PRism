import { DEFAULT_WEIGHTS, RULE_CATEGORY } from "@prism/shared"
import { ArrowRight, Check, Minus } from "lucide-react"
import { Fragment } from "react"
import { Link } from "react-router"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { ShaderCanvas } from "@/components/prism/ShaderCanvas.jsx"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { Reveal } from "@/components/ui/Reveal.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { categoryList } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { COMPARISON, FACTS, PRINCIPLES } from "./demoData.js"
import styles from "./Landing.module.css"

export function categoryRules() {
  return categoryList().map((meta) => {
    const codes = Object.keys(RULE_CATEGORY).filter((code) => RULE_CATEGORY[code] === meta.key)
    return {
      ...meta,
      codes,
      maxPoints: codes.reduce((sum, code) => sum + (DEFAULT_WEIGHTS[code] ?? 0), 0)
    }
  })
}

function BreakableCode({ code }) {
  const parts = code.split("_")
  return parts.map((part, index) => (
    <Fragment key={`${part}-${index}`}>
      {part}
      {index < parts.length - 1 ? (
        <>
          _<wbr />
        </>
      ) : null}
    </Fragment>
  ))
}

export function FactsStrip() {
  return (
    <section className={styles.facts} aria-label="PRism в цифрах">
      {FACTS.map((fact) => (
        <div key={fact.label} className={styles.fact}>
          <span className={styles.factValue}>{fact.value}</span>
          <span className={styles.factLabel}>{fact.label}</span>
        </div>
      ))}
    </section>
  )
}

export function CategorySpectrum() {
  const categories = categoryRules()
  return (
    <section className={styles.section} aria-labelledby="spectrum-title">
      <Reveal className={styles.sectionHead}>
        <p className={styles.overline}>Сигналы</p>
        <h2 id="spectrum-title" className={styles.sectionTitle}>
          Семь категорий — семь цветов
        </h2>
        <p className={styles.sectionLead}>
          Цвет на экране всегда значит одно и то же: категорию сигнала. Следы ИИ — 0 баллов: PRism
          против слопа, а не против ИИ.
        </p>
      </Reveal>
      <Reveal as="ul" className={styles.spectrum}>
        {categories.map((category) => (
          <li
            key={category.key}
            className={styles.spectrumCol}
            style={{ "--cat": category.cssVar, "--cat-glow": category.glowVar }}
          >
            <Link to={`/rules#cat-${category.key}`} className={cx(styles.spectrumLink, "ring")}>
              <CategoryGlyph category={category.key} size={20} />
              <span className={styles.spectrumName}>{category.label}</span>
              <span className={styles.spectrumCodes}>
                {category.codes.slice(0, 3).map((code) => (
                  <span key={code}>
                    <BreakableCode code={code} />
                  </span>
                ))}
                {category.codes.length > 3 ? <span>+{category.codes.length - 3}</span> : null}
              </span>
              <span className={styles.spectrumWeight}>
                {category.maxPoints > 0 ? `до ${category.maxPoints} баллов` : "0 баллов · метка"}
              </span>
            </Link>
          </li>
        ))}
      </Reveal>
    </section>
  )
}

function Cell({ value }) {
  if (value === true) {
    return (
      <span className={styles.cellYes}>
        <Check size={16} strokeWidth={2} aria-hidden="true" />
        <span className="sr-only">Да</span>
      </span>
    )
  }
  if (value === false) {
    return (
      <span className={styles.cellNo}>
        <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">Нет</span>
      </span>
    )
  }
  return value
}

export function Comparison() {
  return (
    <section className={styles.section} aria-labelledby="compare-title">
      <Reveal className={styles.sectionHead}>
        <p className={styles.overline}>Сравнение</p>
        <h2 id="compare-title" className={styles.sectionTitle}>
          Чем PRism отличается
        </h2>
      </Reveal>
      <Reveal className={styles.compareWrap}>
        <table className={styles.compare}>
          <caption className="sr-only">PRism и другие способы разбирать пул-реквесты</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Критерий</span>
              </th>
              {COMPARISON.columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={column.key === "prism" ? styles.comparePrism : undefined}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARISON.rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {COMPARISON.columns.map((column) => (
                  <td
                    key={column.key}
                    className={column.key === "prism" ? styles.comparePrism : undefined}
                  >
                    <Cell value={row[column.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className={styles.compareCards}>
          {COMPARISON.columns.map((column) => (
            <article
              key={column.key}
              className={cx(styles.compareCard, column.key === "prism" && "glass")}
            >
              <h3 className={styles.cardTitle}>{column.label}</h3>
              <dl>
                {COMPARISON.rows.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>
                      <Cell value={row[column.key]} />
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      </Reveal>
    </section>
  )
}

function HoloCard({ item, holo, index }) {
  const move = (event) => {
    if (!holo) {
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty(
      "--mx",
      `${((event.clientX - rect.left) / rect.width) * 100}%`
    )
    event.currentTarget.style.setProperty(
      "--my",
      `${((event.clientY - rect.top) / rect.height) * 100}%`
    )
  }
  return (
    <Link
      to={`/demo/${item.id}`}
      className={cx(styles.prCard, "ring", holo && styles.holo)}
      onPointerMove={move}
    >
      <span className={styles.prTop}>
        <span className={styles.mono}>
          #{index + 1} · {item.prKey}
        </span>
        <VerdictBadge verdict={item.verdict} size="sm" />
      </span>
      <span className={styles.prTitle}>{item.title}</span>
      <span className={styles.prAuthor}>
        <Avatar name={item.authorLogin} src={item.authorAvatar} size={20} />
        <span className={styles.mono}>{item.authorLogin}</span>
      </span>
      <SpectrumBar variant="card" score={item.score ?? 0} categoryPoints={item.categoryPoints} />
    </Link>
  )
}

export function ReferencePrs({ items, loading, heroSuffix }) {
  return (
    <section className={styles.section} aria-labelledby="refs-title">
      <Reveal className={styles.sectionHead}>
        <p className={styles.overline}>Эталонный набор</p>
        <h2 id="refs-title" className={styles.sectionTitle}>
          Посмотрите на настоящих данных
        </h2>
        <p className={styles.sectionLead}>
          Шесть PR, на которых проверяется движок: от чистого исправления до инъекции в описании.
          Откройте любой — это полный отчёт без регистрации.
        </p>
      </Reveal>
      <div className={styles.prGrid}>
        {loading
          ? [0, 1, 2, 3, 4, 5].map((index) => (
              <Skeleton key={index} height={168} radius="var(--radius-md)" />
            ))
          : items.map((item, index) => (
              <Reveal key={item.id} delay={index * 60}>
                <HoloCard item={item} index={index} holo={item.prKey?.endsWith(heroSuffix)} />
              </Reveal>
            ))}
      </div>
    </section>
  )
}

export function Principles() {
  return (
    <section className={styles.section} aria-labelledby="principles-title">
      <Reveal className={styles.sectionHead}>
        <p className={styles.overline}>Принципы</p>
        <h2 id="principles-title" className={styles.sectionTitle}>
          Четыре правила о правилах
        </h2>
      </Reveal>
      <ol className={styles.principles}>
        {PRINCIPLES.map((item, index) => (
          <Reveal as="li" key={item.title} className={styles.principle} delay={index * 60}>
            <span className={styles.principleIndex}>0{index + 1}</span>
            <h3 className={styles.cardTitle}>{item.title}</h3>
            <p className={styles.cardText}>{item.text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}

function CtaFallback() {
  return (
    <div className={cx("fluted", styles.ctaFallback)}>
      <div className="fluted__source" />
      <div className="fluted__glass" />
    </div>
  )
}

export function FinalCta({ demoLink }) {
  return (
    <section className={styles.cta} aria-labelledby="cta-title">
      <div className={styles.ctaBg} aria-hidden="true">
        <ShaderCanvas preset="cta" minWidth={768} fallback={<CtaFallback />} />
      </div>
      <div className={styles.ctaInner}>
        <h2 id="cta-title" className={styles.sectionTitle}>
          Пусть свет покажет, что внутри
        </h2>
        <div className={styles.heroActions}>
          <Button
            variant="primary"
            size="lg"
            to={demoLink}
            iconRight={<ArrowRight size={18} strokeWidth={1.75} />}
          >
            Открыть демо-отчёт
          </Button>
          <Button size="lg" to="/app/repositories">
            Подключить GitHub App
          </Button>
        </div>
      </div>
    </section>
  )
}
