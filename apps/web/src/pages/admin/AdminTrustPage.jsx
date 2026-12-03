import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { qk } from "@/api/queryKeys.js"
import { deleteTrust, listTrust } from "@/api/trust.js"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { TrustBadge } from "@/components/ui/Badge.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog.jsx"
import { DataTable } from "@/components/ui/DataTable.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { IconButton } from "@/components/ui/IconButton.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Pagination } from "@/components/ui/Pagination.jsx"
import { Tabs } from "@/components/ui/Tabs.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { TrustModal } from "@/features/trust/TrustModal.jsx"
import { messageFor } from "@/lib/errors.js"
import { formatDate } from "@/lib/format.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./Admin.module.css"

const TABS = [
  { value: "VOUCHED", label: "Поручились", panelId: "trust-panel" },
  { value: "DENOUNCED", label: "Заблокированы", panelId: "trust-panel" },
  { value: "ALL", label: "Все", panelId: "trust-panel" }
]

const PAGE_SIZE = 25

export default function AdminTrustPage() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState("ALL")
  const [pageNumber, setPageNumber] = useState(1)
  const [modal, setModal] = useState(null)
  const [removing, setRemoving] = useState(null)
  const params = {
    page: pageNumber,
    limit: PAGE_SIZE,
    ...(tab === "ALL" ? {} : { status: tab })
  }
  const query = useQuery({
    queryKey: qk.trust.list(params),
    queryFn: ({ signal }) => listTrust(params, { signal }),
    placeholderData: (previous) => previous
  })
  const remove = useMutation({
    mutationFn: (entry) => deleteTrust(entry.id),
    onSuccess: (_, entry) => {
      queryClient.invalidateQueries({ queryKey: qk.trust.all() })
      queryClient.invalidateQueries({ queryKey: ["contributors"] })
      toast.success(`Запись ${entry.login} удалена`)
      setRemoving(null)
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const columns = [
    {
      key: "login",
      header: "Логин",
      render: (row) => (
        <Link
          to={`/app/contributors/${encodeURIComponent(row.login)}`}
          className={styles.userCell}
          onClick={(event) => event.stopPropagation()}
        >
          <Avatar name={row.login} size={28} />
          <span className={styles.mono}>{row.login}</span>
        </Link>
      )
    },
    {
      key: "status",
      header: "Статус",
      width: 160,
      render: (row) => <TrustBadge status={row.status} size="sm" />
    },
    {
      key: "reason",
      header: "Причина",
      render: (row) => <span className={styles.reason}>{row.reason}</span>
    },
    {
      key: "createdBy",
      header: "Кто добавил",
      width: 160,
      render: (row) => row.createdBy?.name ?? "—"
    },
    { key: "createdAt", header: "Когда", width: 120, render: (row) => formatDate(row.createdAt) },
    {
      key: "actions",
      header: <span className="sr-only">Действия</span>,
      width: 96,
      align: "end",
      render: (row) => (
        <span className={styles.rowActions}>
          <IconButton
            label={`Изменить запись ${row.login}`}
            icon={<Pencil size={14} strokeWidth={1.75} />}
            onClick={() => setModal({ entry: row })}
          />
          <IconButton
            label={`Удалить запись ${row.login}`}
            icon={<Trash2 size={14} strokeWidth={1.75} />}
            onClick={() => setRemoving(row)}
          />
        </span>
      )
    }
  ]

  const meta = query.data?.meta ?? { total: 0 }

  return (
    <div className={page.page}>
      <PageTitle>Список доверия</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          <h1 className={page.title}>Список доверия</h1>
          <p className={page.lead}>Ручные решения о доверии к авторам PR</p>
        </div>
        <Button
          variant="primary"
          iconLeft={<Plus size={16} strokeWidth={1.75} />}
          onClick={() => setModal({})}
        >
          Добавить запись
        </Button>
      </header>
      <InlineAlert tone="info">
        VOUCHED — сигналы автора не учитываются. DENOUNCED — скор любого PR автора = 100.
      </InlineAlert>
      <Tabs
        label="Фильтр по статусу"
        items={TABS}
        value={tab}
        onChange={(value) => {
          setTab(value)
          setPageNumber(1)
        }}
      />
      <div id="trust-panel" role="tabpanel" className={page.stack}>
        <DataTable
          caption="Список доверия"
          columns={columns}
          rows={query.data?.data ?? []}
          loading={query.isPending}
          error={query.error}
          onRetry={() => query.refetch()}
          empty={
            <EmptyState
              compact
              title={tab === "ALL" ? "Список доверия пуст" : "Записей с этим статусом нет"}
              description="Поручиться за автора или заблокировать его можно здесь или в его профиле"
            />
          }
        />
        {meta.total > PAGE_SIZE ? (
          <Pagination
            page={pageNumber}
            pageSize={PAGE_SIZE}
            total={meta.total}
            onPageChange={setPageNumber}
          />
        ) : null}
      </div>
      {modal ? <TrustModal open entry={modal.entry} onClose={() => setModal(null)} /> : null}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
        loading={remove.isPending}
        danger
        title="Удалить запись?"
        description={
          removing
            ? `${removing.login} снова будет оцениваться по общим правилам. Прошлые анализы не пересчитываются.`
            : ""
        }
        confirmLabel="Удалить"
      />
    </div>
  )
}
