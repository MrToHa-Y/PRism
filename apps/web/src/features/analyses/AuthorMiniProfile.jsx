import { useQuery } from "@tanstack/react-query"
import { ArrowRight } from "lucide-react"
import { Link } from "react-router"
import { getContributor } from "@/api/contributors.js"
import { qk } from "@/api/queryKeys.js"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { TrustBadge } from "@/components/ui/Badge.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { formatNumber, formatScorePoints, plural } from "@/lib/format.js"
import styles from "./Report.module.css"

function ageLabel(days) {
  if (!Number.isFinite(days)) {
    return "возраст неизвестен"
  }
  if (days < 60) {
    return `аккаунту ${days} ${plural(days, "день", "дня", "дней")}`
  }
  const months = Math.round(days / 30)
  if (months < 24) {
    return `аккаунту ${months} ${plural(months, "месяц", "месяца", "месяцев")}`
  }
  const years = Math.round(days / 365)
  return `аккаунту ${years} ${plural(years, "год", "года", "лет")}`
}

export function AuthorMiniProfile({ login, avatarUrl }) {
  const query = useQuery({
    queryKey: qk.contributors.detail(login),
    queryFn: ({ signal }) => getContributor(login, { signal }),
    enabled: Boolean(login),
    staleTime: 60_000
  })
  const data = query.data
  const decided = (data?.decisions?.CONFIRMED_SLOP ?? 0) + (data?.decisions?.FALSE_POSITIVE ?? 0)
  return (
    <GlassCard title="Автор PR">
      <div className={styles.author}>
        <Avatar name={login} src={data?.avatarUrl ?? avatarUrl} size={40} />
        <div className={styles.authorMain}>
          <span className={styles.authorLogin}>{login}</span>
          {data ? (
            <span className={styles.muted}>{ageLabel(data.accountAgeDays)}</span>
          ) : (
            <Skeleton width={120} height={12} />
          )}
        </div>
        {data?.trust ? <TrustBadge status={data.trust.status} size="sm" /> : null}
      </div>
      {data ? (
        <dl className={styles.authorStats}>
          <div>
            <dt>Анализов</dt>
            <dd>{formatNumber(data.totals?.analyses ?? 0)}</dd>
          </div>
          <div>
            <dt>Средний скор</dt>
            <dd>{formatScorePoints(data.totals?.avgScore ?? 0)}</dd>
          </div>
          <div>
            <dt>Слоп подтверждён</dt>
            <dd>
              {formatNumber(data.decisions?.CONFIRMED_SLOP ?? 0)}
              <span className={styles.muted}> из {formatNumber(decided)}</span>
            </dd>
          </div>
        </dl>
      ) : query.isPending ? (
        <Skeleton height={48} />
      ) : null}
      <Link to={`/app/contributors/${encodeURIComponent(login)}`} className={styles.moreLink}>
        Все PR автора
        <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </GlassCard>
  )
}

export default AuthorMiniProfile
