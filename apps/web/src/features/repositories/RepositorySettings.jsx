import { verdictFor } from "@prism/shared"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { qk } from "@/api/queryKeys.js"
import { deleteRepository, updateRepository } from "@/api/repositories.js"
import { ScoreGauge } from "@/components/prism/ScoreGauge.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { RangeSlider } from "@/components/ui/RangeSlider.jsx"
import { Toggle } from "@/components/ui/Toggle.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { cx } from "@/lib/cx.js"
import { messageFor } from "@/lib/errors.js"
import { formatPercent } from "@/lib/format.js"
import styles from "./Repositories.module.css"

const FIELDS = ["reviewThreshold", "slopThreshold", "autoAnalyze", "checkRunEnabled"]

export function pickSettings(repository) {
  return Object.fromEntries(FIELDS.map((key) => [key, repository[key]]))
}

export function changedSettings(initial, draft) {
  return Object.fromEntries(
    FIELDS.filter((key) => initial[key] !== draft[key]).map((key) => [key, draft[key]])
  )
}

export function previewShares(scores, thresholds) {
  const counts = { CLEAN: 0, REVIEW: 0, SLOP: 0 }
  for (const score of scores) {
    counts[verdictFor(score, thresholds)] += 1
  }
  const total = scores.length || 1
  return {
    total: scores.length,
    CLEAN: counts.CLEAN / total,
    REVIEW: counts.REVIEW / total,
    SLOP: counts.SLOP / total
  }
}

function clampInt(value, min, max) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) {
    return min
  }
  return Math.max(min, Math.min(max, number))
}

export function RepositorySettings({ repository, scores = [], isAdmin = false }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const initial = useMemo(() => pickSettings(repository), [repository])
  const [draft, setDraft] = useState(initial)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const changes = changedSettings(initial, draft)
  const dirty = Object.keys(changes).length > 0
  const thresholds = { reviewThreshold: draft.reviewThreshold, slopThreshold: draft.slopThreshold }
  const preview = previewShares(scores, thresholds)
  const sorted = [...scores].sort((a, b) => a - b)
  const typical = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0
  const invalid = draft.reviewThreshold >= draft.slopThreshold

  const save = useMutation({
    mutationFn: () => updateRepository(repository.id, changes),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.repositories.detail(repository.id), (current) =>
        current ? { ...current, ...data } : data
      )
      queryClient.invalidateQueries({ queryKey: qk.repositories.list() })
      setDraft(pickSettings({ ...repository, ...data }))
      toast.success("Настройки сохранены")
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const remove = useMutation({
    mutationFn: () => deleteRepository(repository.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: qk.repositories.detail(repository.id) })
      queryClient.invalidateQueries({ queryKey: qk.repositories.all() })
      toast.success(`Репозиторий ${repository.fullName} отключён`)
      navigate("/app/repositories", { replace: true })
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const setThresholds = (next) => setDraft((current) => ({ ...current, ...next }))

  return (
    <div className={styles.settings}>
      <GlassCard
        title="Пороги вердикта"
        description="Скор от порога REVIEW — на проверку, от порога SLOP — вероятный слоп"
      >
        <div className={styles.thresholds}>
          <div className={styles.gaugeBox}>
            <ScoreGauge
              score={typical}
              size={180}
              thresholds={thresholds}
              interactive
              onThresholdsChange={setThresholds}
            />
            <span className={styles.gaugeNote}>
              {scores.length ? "Медиана скора за 30 дней" : "Анализов за 30 дней пока нет"}
            </span>
          </div>
          <div className={styles.thresholdFields}>
            <RangeSlider
              label="Пороги"
              min={1}
              max={99}
              value={[draft.reviewThreshold, draft.slopThreshold]}
              labels={["Порог REVIEW", "Порог SLOP"]}
              onChange={([reviewThreshold, slopThreshold]) =>
                setThresholds({ reviewThreshold, slopThreshold })
              }
            />
            <div className={styles.thresholdInputs}>
              <Input
                label="REVIEW от"
                type="number"
                inputMode="numeric"
                min={1}
                max={98}
                mono
                value={draft.reviewThreshold}
                onChange={(event) =>
                  setThresholds({ reviewThreshold: clampInt(event.target.value, 1, 98) })
                }
                error={invalid ? "Должен быть меньше порога SLOP" : undefined}
              />
              <Input
                label="SLOP от"
                type="number"
                inputMode="numeric"
                min={2}
                max={99}
                mono
                value={draft.slopThreshold}
                onChange={(event) =>
                  setThresholds({ slopThreshold: clampInt(event.target.value, 2, 99) })
                }
              />
            </div>
            <p className={styles.preview} aria-live="polite">
              {preview.total ? (
                <>
                  С новыми порогами за 30 дней: CLEAN{" "}
                  <strong>{formatPercent(preview.CLEAN)}</strong> · REVIEW{" "}
                  <strong>{formatPercent(preview.REVIEW)}</strong> · SLOP{" "}
                  <strong>{formatPercent(preview.SLOP)}</strong>
                </>
              ) : (
                "За 30 дней анализов нет — предпросмотр появится после первых PR"
              )}
            </p>
          </div>
        </div>
      </GlassCard>

      <GlassCard title="Поведение">
        <div className={styles.thresholdFields}>
          <Toggle
            label="Автоанализ"
            description="Анализировать новые PR и каждый новый коммит"
            checked={draft.autoAnalyze}
            onChange={(checked) => setDraft((current) => ({ ...current, autoAnalyze: checked }))}
          />
          <Toggle
            label="Check Run"
            description="Публиковать результат в PR как нейтральную проверку. PRism никогда не ставит статус failure и не блокирует merge"
            checked={draft.checkRunEnabled}
            onChange={(checked) =>
              setDraft((current) => ({ ...current, checkRunEnabled: checked }))
            }
          />
        </div>
      </GlassCard>

      <section className={styles.danger} aria-labelledby="danger-title">
        <div>
          <h2 id="danger-title" className={styles.dangerTitle}>
            Опасная зона
          </h2>
          <p className={styles.preview}>
            {isAdmin
              ? "Отключить репозиторий: анализы и вебхуки перестанут приходить"
              : "Отключить репозиторий может только администратор"}
          </p>
        </div>
        <Button variant="danger" disabled={!isAdmin} onClick={() => setConfirmDelete(true)}>
          Отключить репозиторий
        </Button>
      </section>

      {dirty ? (
        <div className={cx("glass", styles.unsaved)} role="status">
          <span className={styles.preview}>Несохранённые изменения</span>
          <div className={styles.modalActions}>
            <Button variant="ghost" size="sm" onClick={() => setDraft(initial)}>
              Сбросить
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={save.isPending}
              disabled={invalid}
              onClick={() => save.mutate()}
            >
              Сохранить
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        danger
        title="Отключить репозиторий?"
        description={`Репозиторий ${repository.fullName} будет удалён из PRism вместе с анализами. Действие попадёт в аудит.`}
        confirmText={repository.fullName}
        confirmLabel="Отключить"
      />
    </div>
  )
}

export default RepositorySettings
