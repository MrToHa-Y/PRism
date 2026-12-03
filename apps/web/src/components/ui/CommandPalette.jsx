import { useQuery } from "@tanstack/react-query"
import {
  BookOpen,
  CornerDownLeft,
  FileSearch,
  GitPullRequest,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  UserRound
} from "lucide-react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useNavigate } from "react-router"
import { qk } from "@/api/queryKeys.js"
import { search } from "@/api/search.js"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useDebounce } from "@/hooks/useDebounce.js"
import { cx } from "@/lib/cx.js"
import { plural } from "@/lib/format.js"
import styles from "./CommandPalette.module.css"
import { Kbd } from "./Kbd.jsx"
import { Spinner } from "./Spinner.jsx"
import { VerdictBadge } from "./VerdictBadge.jsx"

const PAGES = [
  { label: "Дашборд", to: "/app", icon: LayoutDashboard },
  { label: "Входящие", to: "/app/analyses", icon: GitPullRequest },
  { label: "Новый анализ", to: "/app/analyses/new", icon: Plus },
  { label: "Репозитории", to: "/app/repositories", icon: FileSearch },
  { label: "Правила", to: "/rules", icon: BookOpen },
  { label: "Настройки", to: "/app/settings", icon: Settings }
]

const ADMIN_PAGES = [
  { label: "Админка · Правила", to: "/admin/rules", icon: BookOpen },
  { label: "Админка · Доверие", to: "/admin/trust", icon: UserRound },
  { label: "Админка · Пользователи", to: "/admin/users", icon: UserRound },
  { label: "Админка · Аудит", to: "/admin/audit", icon: FileSearch },
  { label: "Админка · Система", to: "/admin/system", icon: Settings }
]

export function CommandPalette({ open, onClose }) {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const listId = useId()
  const debounced = useDebounce(query.trim(), 200)
  const canSearch = debounced.length >= 2

  const result = useQuery({
    queryKey: qk.search(debounced),
    queryFn: ({ signal }) => search(debounced, { signal }),
    enabled: open && canSearch,
    staleTime: 30_000
  })

  useEffect(() => {
    if (open) {
      setQuery("")
      setActive(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const pages = [...PAGES, ...(isAdmin ? ADMIN_PAGES : [])].filter(
      (page) => !needle || page.label.toLowerCase().includes(needle)
    )
    const list = []
    if (canSearch && result.data) {
      if (result.data.analyses?.length) {
        list.push({
          title: "Анализы",
          items: result.data.analyses.map((item) => ({
            id: `a-${item.id}`,
            to: `/app/analyses/${item.id}`,
            primary: item.prKey,
            secondary: item.title,
            trailing: <VerdictBadge verdict={item.verdict} size="sm" />,
            icon: <GitPullRequest size={16} strokeWidth={1.5} />
          }))
        })
      }
      if (result.data.authors?.length) {
        list.push({
          title: "Авторы",
          items: result.data.authors.map((item) => ({
            id: `u-${item.login}`,
            to: `/app/contributors/${item.login}`,
            primary: item.login,
            mono: true,
            secondary: `${item.analyses} ${plural(item.analyses, "анализ", "анализа", "анализов")}`,
            icon: <UserRound size={16} strokeWidth={1.5} />
          }))
        })
      }
      if (result.data.rules?.length) {
        list.push({
          title: "Правила",
          items: result.data.rules.map((item) => ({
            id: `r-${item.id}`,
            to: `/rules#${item.code}`,
            primary: item.code,
            mono: true,
            secondary: item.name,
            icon: <CategoryGlyph category={item.category} size={16} />
          }))
        })
      }
    }
    if (pages.length) {
      list.push({
        title: "Страницы",
        items: pages.map((page) => {
          const Icon = page.icon
          return {
            id: `p-${page.to}`,
            to: page.to,
            primary: page.label,
            icon: <Icon size={16} strokeWidth={1.5} />
          }
        })
      })
    }
    return list
  }, [query, canSearch, result.data, isAdmin])

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups])

  useEffect(() => {
    setActive(0)
  }, [groups])

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" })
  }, [active, listId])

  useEffect(() => {
    if (!open) {
      return undefined
    }
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = ""
    }
  }, [open])

  if (!open) {
    return null
  }

  const go = (item) => {
    if (!item) {
      return
    }
    onClose()
    navigate(item.to)
  }

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, flat.length - 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === "Enter") {
      event.preventDefault()
      go(flat[active])
    } else if (event.key === "Escape") {
      event.preventDefault()
      onClose()
    } else if (event.key === "Tab") {
      event.preventDefault()
    }
  }

  let offset = 0
  return createPortal(
    <div className={styles.root}>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <div
        className={cx(styles.panel, "glass--modal")}
        role="dialog"
        aria-modal="true"
        aria-label="Командная палитра"
      >
        <div className={styles.search}>
          <Search size={18} strokeWidth={1.5} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="PR, автор, правило или страница"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={flat[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
          />
          {result.isFetching ? <Spinner size={16} label="Ищем" /> : <Kbd>Esc</Kbd>}
        </div>
        <div id={listId} role="listbox" className={styles.list} aria-label="Результаты">
          {groups.map((group) => {
            const start = offset
            offset += group.items.length
            return (
              <div key={group.title} role="group" aria-label={group.title} className={styles.group}>
                <p className={styles.groupTitle} aria-hidden="true">
                  {group.title}
                </p>
                {group.items.map((item, index) => {
                  const position = start + index
                  return (
                    <div
                      key={item.id}
                      id={`${listId}-${position}`}
                      role="option"
                      aria-selected={position === active}
                      className={cx(styles.item, position === active && styles.active)}
                      onPointerMove={() => setActive(position)}
                      onClick={() => go(item)}
                    >
                      <span className={styles.icon}>{item.icon}</span>
                      <span className={styles.text}>
                        <span className={cx(styles.primary, item.mono && styles.mono)}>
                          {item.primary}
                        </span>
                        {item.secondary ? (
                          <span className={styles.secondary}>{item.secondary}</span>
                        ) : null}
                      </span>
                      {item.trailing}
                      {position === active ? (
                        <CornerDownLeft
                          size={14}
                          strokeWidth={1.5}
                          className={styles.enter}
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )
          })}
          {!flat.length ? (
            <p className={styles.empty}>
              {canSearch && result.isFetching
                ? "Ищем…"
                : `Ничего не нашлось по запросу «${query.trim()}»`}
            </p>
          ) : null}
        </div>
        <footer className={styles.footer}>
          <span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> выбрать
          </span>
          <span>
            <Kbd>Enter</Kbd> открыть
          </span>
          <span className={styles.hint}>Поиск по PR — от 2 символов</span>
        </footer>
      </div>
    </div>,
    document.body
  )
}

export default CommandPalette
