import { updateProfileBody } from "@prism/shared"
import { useMutation } from "@tanstack/react-query"
import { useSearchParams } from "react-router"
import { updateProfile } from "@/api/users.js"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { Badge } from "@/components/ui/Badge.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { SegmentedControl } from "@/components/ui/SegmentedControl.jsx"
import { Tabs } from "@/components/ui/Tabs.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { Toggle } from "@/components/ui/Toggle.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { SecuritySettings } from "@/features/settings/SecuritySettings.jsx"
import styles from "@/features/settings/Settings.module.css"
import { useAuth } from "@/hooks/useAuth.js"
import { usePrefs } from "@/hooks/usePrefs.js"
import { useZodForm } from "@/hooks/useZodForm.js"
import { cx } from "@/lib/cx.js"
import { messageFor } from "@/lib/errors.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"

const TABS = [
  { value: "profile", label: "Профиль", panelId: "settings-panel" },
  { value: "security", label: "Безопасность", panelId: "settings-panel" },
  { value: "interface", label: "Интерфейс", panelId: "settings-panel" }
]

const PREVIEW_POINTS = {
  author: 30,
  description: 23,
  commits: 5,
  diff: 10,
  branch: 5,
  traces: 0,
  llm: 5
}

function ProfileSettings() {
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const form = useZodForm(updateProfileBody, { name: user?.name ?? "" })
  const save = useMutation({
    mutationFn: (values) => updateProfile(values),
    onSuccess: (data) => {
      updateUser(data)
      toast.success("Имя сохранено")
    },
    onError: (error) => {
      if (!form.setServerErrors(error)) {
        toast.error(messageFor(error))
      }
    }
  })
  const submit = form.handleSubmit((values) => save.mutateAsync(values).catch(() => {}))
  const changed = form.values.name.trim() !== (user?.name ?? "")

  return (
    <GlassCard title="Профиль">
      <form className={styles.form} onSubmit={submit} noValidate>
        <Input label="Имя" autoComplete="name" {...form.field("name")} />
        <Input
          label="Email"
          value={user?.email ?? ""}
          readOnly
          hint="Email служит логином и не меняется в интерфейсе"
        />
        <div className={styles.field}>
          <span className={styles.label}>Роль</span>
          <span>
            <Badge>{user?.role === "ADMIN" ? "Администратор" : "Пользователь"}</Badge>
          </span>
          <span className={styles.hint}>Роль меняет администратор на странице «Пользователи»</span>
        </div>
        <div className={styles.formActions}>
          <Button type="submit" variant="primary" disabled={!changed} loading={save.isPending}>
            Сохранить
          </Button>
        </div>
      </form>
    </GlassCard>
  )
}

function InterfaceSettings() {
  const [prefs, setPrefs] = usePrefs()
  return (
    <div className={styles.stack}>
      <GlassCard title="Отображение">
        <div className={styles.form}>
          <Toggle
            label="Режим проектора"
            description="Повышенный контраст текста и рамок, ярче лучи — для показа на большом экране"
            checked={prefs.projector}
            onChange={(projector) => setPrefs({ projector })}
          />
          <div className={cx("glass", styles.preview)} aria-label="Предпросмотр карточки">
            <div className={styles.previewHead}>
              <span className={styles.previewKey}>openfield/tinyparse #427</span>
              <VerdictBadge verdict="SLOP" size="sm" />
            </div>
            <span className={styles.previewTitle}>Fix critical memory leak in parser module</span>
            <SpectrumBar variant="card" score={78} categoryPoints={PREVIEW_POINTS} />
          </div>
          <Toggle
            label="Уменьшить движение"
            description="Отключает проход света, счётчики и покачивание призмы. Переопределяет системную настройку"
            checked={prefs.reducedMotion}
            onChange={(reducedMotion) => setPrefs({ reducedMotion })}
          />
          <div className={styles.field}>
            <span className={styles.label}>Плотность таблиц</span>
            <SegmentedControl
              label="Плотность таблиц"
              items={[
                { value: "comfortable", label: "Обычная" },
                { value: "compact", label: "Компактная" }
              ]}
              value={prefs.density}
              onChange={(density) => setPrefs({ density })}
            />
            <span className={styles.hint}>
              Компактная — строки 44 px вместо 56, больше PR на экране
            </span>
          </div>
        </div>
      </GlassCard>
      <p className={page.muted}>Настройки интерфейса хранятся в этом браузере</p>
    </div>
  )
}

export default function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get("tab")
  const tab = TABS.some((item) => item.value === requested) ? requested : "profile"
  return (
    <div className={page.page}>
      <PageTitle>Настройки</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          <h1 className={page.title}>Настройки</h1>
        </div>
      </header>
      <Tabs
        label="Разделы настроек"
        items={TABS}
        value={tab}
        onChange={(value) =>
          setSearchParams(value === "profile" ? {} : { tab: value }, { replace: true })
        }
      />
      <div id="settings-panel" role="tabpanel" className={page.narrow}>
        {tab === "profile" ? <ProfileSettings /> : null}
        {tab === "security" ? <SecuritySettings /> : null}
        {tab === "interface" ? <InterfaceSettings /> : null}
      </div>
    </div>
  )
}
