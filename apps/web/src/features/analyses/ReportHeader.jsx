import { ExternalLink, Link2, MoreHorizontal, RotateCw, Trash2 } from "lucide-react"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { IconButton } from "@/components/ui/IconButton.jsx"
import { MenuItem, Popover } from "@/components/ui/Popover.jsx"
import { StatusBadge } from "@/components/ui/StatusBadge.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { formatDate, formatNumber, formatRelative, plural } from "@/lib/format.js"
import styles from "./Report.module.css"

export function ReportHeader({
  analysis,
  onRerun,
  rerunning,
  onCopyLink,
  onDelete,
  readOnly = false
}) {
  const files = analysis.changedFiles ?? analysis.metrics?.filesChanged
  const done = analysis.status === "DONE"
  return (
    <header className={styles.header}>
      <div className={styles.headerTop}>
        <div className={styles.headerMain}>
          <h1 className={styles.headerTitle}>{analysis.title || analysis.prKey}</h1>
          <ul className={styles.meta} aria-label="О пул-реквесте">
            <li>
              {done && analysis.verdict ? (
                <VerdictBadge verdict={analysis.verdict} size="md" />
              ) : (
                <StatusBadge status={analysis.status} />
              )}
            </li>
            <li className={styles.mono}>{analysis.prKey?.replace("#", " #")}</li>
            <li className={styles.metaAuthor}>
              <Avatar name={analysis.authorLogin} src={analysis.authorAvatar} size={20} />
              <span className={styles.mono}>{analysis.authorLogin}</span>
            </li>
            {analysis.headRef ? (
              <li className={styles.mono}>
                {analysis.headRef} → {analysis.baseRef ?? "main"}
              </li>
            ) : null}
            {Number.isFinite(analysis.additions) ? (
              <li className={styles.mono}>
                <span className={styles.additions}>+{formatNumber(analysis.additions)}</span>{" "}
                <span className={styles.deletions}>−{formatNumber(analysis.deletions ?? 0)}</span>
              </li>
            ) : null}
            {Number.isFinite(files) ? (
              <li>
                {files} {plural(files, "файл", "файла", "файлов")}
              </li>
            ) : null}
            <li>
              <time dateTime={analysis.createdAt} title={formatDate(analysis.createdAt)}>
                {formatRelative(analysis.createdAt)}
              </time>
            </li>
            {analysis.prUrl ? (
              <li>
                <a
                  className={styles.inlineLink}
                  href={analysis.prUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub
                  <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                </a>
              </li>
            ) : null}
          </ul>
        </div>
        {readOnly ? null : (
          <div className={styles.headerActions}>
            <Button
              variant="ghost"
              size="sm"
              iconLeft={<RotateCw size={14} strokeWidth={1.75} />}
              onClick={onRerun}
              loading={rerunning}
              disabled={!done && analysis.status !== "FAILED"}
            >
              Перезапустить
            </Button>
            <IconButton
              label="Скопировать ссылку"
              icon={<Link2 size={16} strokeWidth={1.5} />}
              onClick={onCopyLink}
            />
            <Popover
              label="Действия с анализом"
              trigger={
                <IconButton
                  label="Ещё"
                  tooltip={false}
                  icon={<MoreHorizontal size={16} strokeWidth={1.5} />}
                />
              }
            >
              {({ close }) => (
                <div role="menu">
                  <MenuItem
                    danger
                    icon={<Trash2 size={14} strokeWidth={1.75} />}
                    onClick={() => {
                      close()
                      onDelete()
                    }}
                  >
                    Удалить анализ
                  </MenuItem>
                </div>
              )}
            </Popover>
          </div>
        )}
      </div>
      {done ? (
        <SpectrumBar
          variant="header"
          score={analysis.score}
          categoryPoints={analysis.categoryPoints}
          showScore={false}
        />
      ) : null}
    </header>
  )
}

export default ReportHeader
