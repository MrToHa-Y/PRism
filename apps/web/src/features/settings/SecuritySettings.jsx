import { changePasswordBody } from "@prism/shared"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { LogOut, Monitor, Smartphone } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { changePassword, listSessions, logoutAll, revokeSession } from "@/api/auth.js"
import { qk } from "@/api/queryKeys.js"
import { Badge } from "@/components/ui/Badge.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { PasswordInput } from "@/components/ui/Input.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useConfig } from "@/hooks/useConfig.js"
import { useZodForm } from "@/hooks/useZodForm.js"
import { messageFor } from "@/lib/errors.js"
import { formatRelative } from "@/lib/format.js"
import styles from "./Settings.module.css"

export function describeAgent(userAgent) {
  if (!userAgent) {
    return { label: "Неизвестное устройство", mobile: false }
  }
  const browser =
    [
      ["Edg/", "Edge"],
      ["OPR/", "Opera"],
      ["YaBrowser", "Яндекс Браузер"],
      ["Firefox/", "Firefox"],
      ["Chrome/", "Chrome"],
      ["Safari/", "Safari"]
    ].find(([token]) => userAgent.includes(token))?.[1] ?? "Браузер"
  const os =
    [
      ["Windows", "Windows"],
      ["Android", "Android"],
      ["iPhone", "iOS"],
      ["iPad", "iPadOS"],
      ["Mac OS X", "macOS"],
      ["Linux", "Linux"]
    ].find(([token]) => userAgent.includes(token))?.[1] ?? null
  const mobile = /Android|iPhone|iPad|Mobile/.test(userAgent)
  return { label: os ? `${browser} · ${os}` : browser, mobile }
}

function PasswordForm() {
  const toast = useToast()
  const form = useZodForm(changePasswordBody, { currentPassword: "", newPassword: "" })
  const [confirm, setConfirm] = useState("")
  const [confirmError, setConfirmError] = useState(null)
  const save = useMutation({
    mutationFn: (values) => changePassword(values),
    onSuccess: () => {
      toast.success("Пароль изменён")
      form.setField("currentPassword", "")
      form.setField("newPassword", "")
      setConfirm("")
    },
    onError: (error) => {
      if (form.setServerErrors(error)) {
        return
      }
      if (error.status === 401) {
        form.setFieldError("currentPassword", "Неверный текущий пароль")
        return
      }
      toast.error(messageFor(error))
    }
  })
  const submit = form.handleSubmit(async (values) => {
    if (confirm !== values.newPassword) {
      setConfirmError("Пароли не совпадают")
      return
    }
    setConfirmError(null)
    await save.mutateAsync(values).catch(() => {})
  })

  return (
    <GlassCard title="Пароль" description="От 8 символов, с буквой и цифрой">
      <form className={styles.form} onSubmit={submit} noValidate>
        <PasswordInput
          label="Текущий пароль"
          autoComplete="current-password"
          {...form.field("currentPassword")}
        />
        <PasswordInput
          label="Новый пароль"
          autoComplete="new-password"
          {...form.field("newPassword")}
        />
        <PasswordInput
          label="Повторите новый пароль"
          autoComplete="new-password"
          value={confirm}
          error={confirmError}
          onChange={(event) => {
            setConfirm(event.target.value)
            setConfirmError(null)
          }}
        />
        <div className={styles.formActions}>
          <Button type="submit" variant="primary" loading={form.submitting || save.isPending}>
            Сменить пароль
          </Button>
        </div>
      </form>
    </GlassCard>
  )
}

function Sessions() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const { logout } = useAuth()
  const [confirmAll, setConfirmAll] = useState(false)
  const query = useQuery({
    queryKey: qk.auth.sessions(),
    queryFn: ({ signal }) => listSessions({ signal })
  })
  const revoke = useMutation({
    mutationFn: (familyId) => revokeSession(familyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.auth.sessions() })
      toast.success("Устройство отключено")
    },
    onError: (error) => toast.error(messageFor(error))
  })
  const revokeAll = useMutation({
    mutationFn: () => logoutAll(),
    onSuccess: async () => {
      await logout()
      navigate("/login", { replace: true })
    },
    onError: (error) => toast.error(messageFor(error))
  })
  const sessions = [...(Array.isArray(query.data) ? query.data : (query.data?.data ?? []))].sort(
    (a, b) => Number(b.current) - Number(a.current)
  )

  return (
    <GlassCard
      title="Активные сессии"
      description="Устройства, где вы вошли в PRism. Сессия живёт, пока обновляется refresh-токен"
      actions={
        <Button
          variant="danger"
          size="sm"
          iconLeft={<LogOut size={14} strokeWidth={1.75} />}
          onClick={() => setConfirmAll(true)}
        >
          Выйти со всех устройств
        </Button>
      }
    >
      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} compact />
      ) : query.isPending ? (
        <Skeleton height={120} />
      ) : (
        <ul className={styles.sessions}>
          {sessions.map((session) => {
            const agent = describeAgent(session.userAgent)
            const Icon = agent.mobile ? Smartphone : Monitor
            return (
              <li key={session.familyId} className={styles.session}>
                <Icon
                  size={20}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className={styles.sessionIcon}
                />
                <div className={styles.sessionMain}>
                  <span className={styles.sessionTitle}>
                    {agent.label}
                    {session.current ? <Badge size="sm">Эта сессия</Badge> : null}
                  </span>
                  <span className={styles.sessionMeta}>
                    {session.ip ?? "IP скрыт"} · вход {formatRelative(session.createdAt)} ·
                    активность {formatRelative(session.lastUsedAt)}
                  </span>
                </div>
                {session.current ? null : (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={revoke.isPending && revoke.variables === session.familyId}
                    onClick={() => revoke.mutate(session.familyId)}
                  >
                    Отключить
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        onConfirm={() => revokeAll.mutate()}
        loading={revokeAll.isPending}
        danger
        title="Выйти со всех устройств?"
        description="Все refresh-токены будут отозваны. Вам придётся войти заново на всех устройствах."
        confirmLabel="Выйти везде"
      />
    </GlassCard>
  )
}

export function SecuritySettings() {
  const { flags } = useConfig()
  return (
    <div className={styles.stack}>
      <PasswordForm />
      {flags.AUTH_REFRESH ? <Sessions /> : null}
    </div>
  )
}

export default SecuritySettings
