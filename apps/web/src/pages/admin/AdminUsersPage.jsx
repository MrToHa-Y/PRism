import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Search } from "lucide-react"
import { useState } from "react"
import { qk } from "@/api/queryKeys.js"
import { changeRole, listUsers } from "@/api/users.js"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog.jsx"
import { DataTable } from "@/components/ui/DataTable.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { Pagination } from "@/components/ui/Pagination.jsx"
import { Select } from "@/components/ui/Select.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { Tooltip } from "@/components/ui/Tooltip.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useDebounce } from "@/hooks/useDebounce.js"
import { messageFor } from "@/lib/errors.js"
import { formatDate, formatNumber, formatRelative } from "@/lib/format.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./Admin.module.css"

const ROLE_OPTIONS = [
  { value: "USER", label: "user" },
  { value: "ADMIN", label: "admin" }
]

const PAGE_SIZE = 25

export function roleChangeText(user, role) {
  if (role === "ADMIN") {
    return `Сделать ${user.name} администратором? Он получит доступ к правилам, списку доверия и аудиту.`
  }
  return `Снять с ${user.name} права администратора? Он увидит только свои анализы и репозитории.`
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { user: me } = useAuth()
  const [search, setSearch] = useState("")
  const [pageNumber, setPageNumber] = useState(1)
  const [pending, setPending] = useState(null)
  const q = useDebounce(search.trim(), 300)
  const params = { page: pageNumber, limit: PAGE_SIZE, ...(q ? { q } : {}) }
  const query = useQuery({
    queryKey: qk.users.list(params),
    queryFn: ({ signal }) => listUsers(params, { signal }),
    placeholderData: (previous) => previous
  })
  const save = useMutation({
    mutationFn: ({ user, role }) => changeRole(user.id, role),
    onSuccess: (_, { user, role }) => {
      queryClient.invalidateQueries({ queryKey: qk.users.all() })
      toast.success(`${user.name}: роль ${role === "ADMIN" ? "admin" : "user"}`)
      setPending(null)
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const columns = [
    {
      key: "user",
      header: "Пользователь",
      render: (row) => (
        <span className={styles.userCell}>
          <Avatar name={row.name} size={32} />
          <span className={styles.userText}>
            <span className={styles.userName}>
              {row.name}
              {row.id === me?.id ? <span className={styles.you}>вы</span> : null}
            </span>
            <span className={styles.mono}>{row.email}</span>
          </span>
        </span>
      )
    },
    {
      key: "role",
      header: "Роль",
      width: 160,
      render: (row) => {
        const self = row.id === me?.id
        const select = (
          <span className={styles.roleSelect}>
            <Select
              size="sm"
              label={<span className="sr-only">Роль {row.name}</span>}
              options={ROLE_OPTIONS}
              value={row.role}
              disabled={self}
              onChange={(role) => role !== row.role && setPending({ user: row, role })}
            />
          </span>
        )
        return self ? (
          <Tooltip content="Нельзя изменить собственную роль">{select}</Tooltip>
        ) : (
          select
        )
      }
    },
    {
      key: "createdAt",
      header: "Регистрация",
      width: 184,
      render: (row) => formatDate(row.createdAt)
    },
    {
      key: "lastLoginAt",
      header: "Последний вход",
      width: 144,
      render: (row) => (row.lastLoginAt ? formatRelative(row.lastLoginAt) : "не входил")
    },
    {
      key: "analysesCount",
      header: "Анализов",
      width: 104,
      align: "end",
      numeric: true,
      render: (row) => formatNumber(row.analysesCount)
    }
  ]

  const meta = query.data?.meta ?? { total: 0 }

  return (
    <div className={page.page}>
      <PageTitle>Пользователи</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          <h1 className={page.title}>Пользователи</h1>
          <p className={page.lead}>
            {meta.total ? `${formatNumber(meta.total)} · ` : ""}роли и активность. Пароли и их хеши
            здесь не показываются и не приходят с сервера
          </p>
        </div>
        <Input
          size="sm"
          className={styles.search}
          label={<span className="sr-only">Поиск пользователей</span>}
          placeholder="Имя или email"
          iconLeft={<Search size={14} strokeWidth={1.75} />}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPageNumber(1)
          }}
        />
      </header>
      <DataTable
        caption="Пользователи"
        columns={columns}
        rows={query.data?.data ?? []}
        loading={query.isPending}
        error={query.error}
        onRetry={() => query.refetch()}
        empty={<EmptyState compact title="Никого не нашли" description="Проверьте имя или email" />}
      />
      {meta.total > PAGE_SIZE ? (
        <Pagination
          page={pageNumber}
          pageSize={PAGE_SIZE}
          total={meta.total}
          onPageChange={setPageNumber}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={() => pending && save.mutate(pending)}
        loading={save.isPending}
        danger={pending?.role === "ADMIN"}
        title="Сменить роль?"
        description={pending ? roleChangeText(pending.user, pending.role) : ""}
        confirmLabel={pending?.role === "ADMIN" ? "Сделать администратором" : "Снять права"}
      />
    </div>
  )
}
