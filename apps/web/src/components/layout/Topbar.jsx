import { LogOut, Menu, Plus, Search, Settings } from "lucide-react"
import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { IconButton } from "@/components/ui/IconButton.jsx"
import { Kbd } from "@/components/ui/Kbd.jsx"
import { MenuItem, MenuSeparator, Popover } from "@/components/ui/Popover.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { cx } from "@/lib/cx.js"
import { Breadcrumbs } from "./Breadcrumbs.jsx"
import { QueueIndicator } from "./QueueIndicator.jsx"
import styles from "./Topbar.module.css"

function ProfileMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <Popover
      label="Профиль"
      width={264}
      trigger={
        <button
          type="button"
          className={cx(styles.profile, "ring")}
          aria-label={`Профиль: ${user?.name ?? ""}`}
        >
          <Avatar name={user?.name} size={32} />
        </button>
      }
    >
      {({ close }) => (
        <div role="menu" aria-label="Меню профиля">
          <div className={styles.identity}>
            <p className={styles.name}>{user?.name}</p>
            <p className={styles.email}>{user?.email}</p>
            <p className={styles.role}>{user?.role === "ADMIN" ? "admin" : "user"}</p>
          </div>
          <MenuSeparator />
          <MenuItem
            icon={<Settings strokeWidth={1.5} />}
            onClick={() => {
              close()
              navigate("/app/settings")
            }}
          >
            Настройки
          </MenuItem>
          <MenuItem
            icon={<LogOut strokeWidth={1.5} />}
            onClick={async () => {
              close()
              await logout()
            }}
          >
            Выйти
          </MenuItem>
        </div>
      )}
    </Popover>
  )
}

export function Topbar({ onOpenPalette, onOpenMenu }) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <header className={cx(styles.topbar, scrolled && styles.scrolled)}>
      <div className={styles.left}>
        {onOpenMenu ? (
          <IconButton
            className={styles.menuButton}
            label="Открыть меню"
            size="sm"
            icon={<Menu size={18} strokeWidth={1.5} />}
            onClick={onOpenMenu}
          />
        ) : null}
        <Breadcrumbs />
      </div>
      <button
        type="button"
        className={cx(styles.search, "ring")}
        onClick={onOpenPalette}
        aria-label="Поиск по PR, авторам, правилам"
        aria-keyshortcuts="Control+K"
      >
        <Search size={16} strokeWidth={1.5} aria-hidden="true" />
        <span className={styles.searchText}>Поиск по PR, авторам, правилам</span>
        <span className={styles.searchKeys}>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      <div className={styles.right}>
        <QueueIndicator />
        <Button
          size="sm"
          to="/app/analyses/new"
          className={styles.newButton}
          iconLeft={<Plus strokeWidth={1.5} />}
        >
          Новый анализ
        </Button>
        <ProfileMenu />
      </div>
    </header>
  )
}

export default Topbar
