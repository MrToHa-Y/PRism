import { LoadingRegion, Skeleton } from "@/components/ui/Skeleton.jsx"
import { cx } from "@/lib/cx.js"
import styles from "./PageLoader.module.css"

export function PageLoader({ contained = false }) {
  return (
    <LoadingRegion label="Загружаем страницу">
      <div className={cx(styles.root, contained && styles.contained)}>
        <Skeleton width={240} height={34} radius="var(--radius-sm)" />
        <Skeleton width="44%" height={14} />
        <div className={styles.grid}>
          <Skeleton height={128} radius="var(--radius-md)" />
          <Skeleton height={128} radius="var(--radius-md)" />
          <Skeleton height={128} radius="var(--radius-md)" />
        </div>
        <Skeleton height={320} radius="var(--radius-md)" />
      </div>
    </LoadingRegion>
  )
}

export default PageLoader
