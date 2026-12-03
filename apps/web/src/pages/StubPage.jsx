import { EmptyState } from "@/components/ui/EmptyState.jsx"
import styles from "./StubPage.module.css"

export function PageTitle({ children }) {
  return <title>{`${children} · PRism`}</title>
}

export function StubPage({
  title,
  overline,
  description = "Экран появится в одной из следующих фаз сборки."
}) {
  return (
    <section className={styles.root}>
      <PageTitle>{title}</PageTitle>
      <header className={styles.header}>
        {overline ? <p className={styles.overline}>{overline}</p> : null}
        <h1 className={styles.title}>{title}</h1>
      </header>
      <div className={styles.body}>
        <EmptyState title="Раздел в разработке" description={description} />
      </div>
    </section>
  )
}

export default StubPage
