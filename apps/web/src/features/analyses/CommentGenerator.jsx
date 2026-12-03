import { useQuery } from "@tanstack/react-query"
import { Copy, Lock } from "lucide-react"
import { useState } from "react"
import { getComment } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { Button } from "@/components/ui/Button.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { SkeletonText } from "@/components/ui/Skeleton.jsx"
import { Tabs } from "@/components/ui/Tabs.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import styles from "./Report.module.css"

const TONES = [
  { value: "neutral", label: "Нейтрально" },
  { value: "detailed", label: "Подробно" },
  { value: "short", label: "Коротко" }
]

export function CommentGenerator({ analysisId, readOnly = false }) {
  const [tone, setTone] = useState("neutral")
  const toast = useToast()
  const query = useQuery({
    queryKey: qk.analyses.comment(analysisId, tone),
    queryFn: ({ signal }) => getComment(analysisId, tone, { signal }),
    staleTime: 5 * 60_000,
    enabled: !readOnly
  })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(query.data?.markdown ?? "")
      toast.success("Комментарий скопирован")
    } catch {
      toast.error("Не удалось скопировать — выделите текст вручную")
    }
  }

  return (
    <GlassCard
      title="Комментарий для автора"
      description="Вежливый черновик из советов сработавших правил, без слова «слоп»"
      actions={
        <Button
          size="sm"
          iconLeft={<Copy size={14} strokeWidth={1.75} />}
          onClick={copy}
          disabled={readOnly || !query.data}
        >
          Скопировать
        </Button>
      }
    >
      <div className={styles.commentBody}>
        <Tabs label="Тон комментария" value={tone} onChange={setTone} items={TONES} />
        {readOnly ? (
          <div className={styles.locked}>
            <div className={styles.lockedLines} aria-hidden="true">
              <SkeletonText lines={4} />
            </div>
            <p className={styles.lockedNote}>
              <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
              Черновик комментария доступен после входа
            </p>
          </div>
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} compact />
        ) : query.data ? (
          <pre className={styles.markdown} aria-label="Текст комментария">
            {query.data.markdown}
          </pre>
        ) : (
          <div className={styles.markdown}>
            <SkeletonText lines={5} />
          </div>
        )}
        <InlineAlert tone="info">
          Комментарий увидит автор PR. Перечитайте его перед отправкой.
        </InlineAlert>
      </div>
    </GlassCard>
  )
}

export default CommentGenerator
