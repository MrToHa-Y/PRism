import { CircleSlash, ExternalLink, MoreHorizontal, RotateCw, ShieldAlert } from "lucide-react"
import { Link } from "react-router"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { DecisionBadge } from "@/components/ui/Badge.jsx"
import { DataTable } from "@/components/ui/DataTable.jsx"
import { IconButton } from "@/components/ui/IconButton.jsx"
import { MenuItem, MenuSeparator, Popover } from "@/components/ui/Popover.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { StatusBadge } from "@/components/ui/StatusBadge.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { cx } from "@/lib/cx.js"
import { formatDate, formatRelative } from "@/lib/format.js"
import styles from "./Inbox.module.css"

function RowMenu({ row, onAction }) {
  return (
    <span onClick={(event) => event.stopPropagation()}>
      <Popover
        label={`Действия с ${row.prKey}`}
        trigger={
          <IconButton
            size="sm"
            tooltip={false}
            label={`Действия с ${row.prKey}`}
            icon={<MoreHorizontal size={16} strokeWidth={1.5} />}
          />
        }
      >
        {({ close }) => (
          <div role="menu">
            <MenuItem
              icon={<ExternalLink size={14} strokeWidth={1.75} />}
              onClick={() => {
                close()
                onAction("open", row)
              }}
            >
              Открыть отчёт
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              icon={<ShieldAlert size={14} strokeWidth={1.75} />}
              disabled={row.status !== "DONE"}
              onClick={() => {
                close()
                onAction("CONFIRMED_SLOP", row)
              }}
            >
              Подтвердить слоп
            </MenuItem>
            <MenuItem
              icon={<CircleSlash size={14} strokeWidth={1.75} />}
              disabled={row.status !== "DONE"}
              onClick={() => {
                close()
                onAction("FALSE_POSITIVE", row)
              }}
            >
              Ложное срабатывание
            </MenuItem>
            <MenuItem
              icon={<RotateCw size={14} strokeWidth={1.75} />}
              onClick={() => {
                close()
                onAction("rerun", row)
              }}
            >
              Перезапустить
            </MenuItem>
          </div>
        )}
      </Popover>
    </span>
  )
}

export function analysisColumns({ onAction, showAuthor = true, showTime = true, compact = false }) {
  const columns = [
    {
      key: "verdict",
      header: "Вердикт",
      width: compact ? 104 : 112,
      skeletonWidth: 64,
      render: (row) =>
        row.status === "DONE" && row.verdict ? (
          <VerdictBadge verdict={row.verdict} size="sm" />
        ) : (
          <StatusBadge status={row.status} size="sm" />
        )
    },
    {
      key: "title",
      header: "Пул-реквест",
      skeletonWidth: "80%",
      render: (row) => (
        <span className={styles.prCell}>
          <span className={styles.prKey}>{row.prKey?.replace("#", " #")}</span>
          <Link
            to={`/app/analyses/${row.id}`}
            className={styles.prTitle}
            onClick={(event) => event.stopPropagation()}
          >
            {row.title || "Без заголовка"}
          </Link>
        </span>
      )
    }
  ]
  if (showAuthor) {
    columns.push({
      key: "author",
      header: "Автор",
      width: 200,
      skeletonWidth: 120,
      render: (row) => (
        <span className={styles.authorCell}>
          <Avatar name={row.authorLogin} src={row.authorAvatar} size={24} />
          <span className={styles.mono}>{row.authorLogin}</span>
        </span>
      )
    })
  }
  const tail = [
    {
      key: "score",
      header: "Скор",
      sortable: true,
      width: compact ? 160 : 168,
      skeletonWidth: compact ? 96 : 120,
      render: (row) =>
        row.status === "DONE" ? (
          <SpectrumBar score={row.score} categoryPoints={row.categoryPoints} />
        ) : (
          <Skeleton width={120} height={6} />
        )
    },
    !compact && {
      key: "decision",
      header: "Решение",
      width: 176,
      skeletonWidth: 96,
      render: (row) =>
        row.status === "DONE" ? <DecisionBadge decision={row.decision} size="sm" /> : null
    },
    showTime && {
      key: "createdAt",
      header: "Время",
      sortable: true,
      width: compact ? 104 : 136,
      align: "end",
      skeletonWidth: 72,
      render: (row) => (
        <time className={styles.time} dateTime={row.createdAt} title={formatDate(row.createdAt)}>
          {formatRelative(row.createdAt)}
        </time>
      )
    }
  ]
  columns.push(...tail.filter(Boolean))
  if (onAction) {
    columns.push({
      key: "actions",
      header: <span className="sr-only">Действия</span>,
      width: 48,
      align: "end",
      skeletonWidth: 16,
      render: (row) => <RowMenu row={row} onAction={onAction} />
    })
  }
  return columns
}

export function AnalysesTable({
  rows,
  loading,
  error,
  onRetry,
  sort,
  onSortChange,
  selected,
  onSelectionChange,
  cursorId,
  freshIds,
  onRowClick,
  onAction,
  empty,
  showAuthor = true,
  showTime = true,
  density = "comfortable",
  selectable = true
}) {
  return (
    <DataTable
      caption="Анализы пул-реквестов"
      columns={analysisColumns({ onAction, showAuthor, showTime, compact: density === "compact" })}
      rows={rows}
      loading={loading}
      error={error}
      onRetry={onRetry}
      sort={sort}
      onSortChange={onSortChange}
      selectable={selectable}
      selected={selected}
      onSelectionChange={onSelectionChange}
      onRowClick={onRowClick}
      density={density}
      rowClassName={(row) =>
        cx(row.id === cursorId && styles.cursorRow, freshIds?.has(row.id) && styles.freshRow)
      }
      empty={empty}
    />
  )
}

export default AnalysesTable
