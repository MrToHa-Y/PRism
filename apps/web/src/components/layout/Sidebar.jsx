import {
  Activity,
  BookOpen,
  FolderGit2,
  Inbox,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScrollText,
  ShieldCheck,
  Users
} from "lucide-react"
import { NavLink } from "react-router"
import { PrismLogo } from "@/components/prism/PrismLogo.jsx"
import { Tooltip } from "@/components/ui/Tooltip.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useConfig } from "@/hooks/useConfig.js"
import { cx } from "@/lib/cx.js"
import styles from "./Sidebar.module.css"

const WORK = [
  { to: "/app", label: "Дашборд", icon: LayoutDashboard, end: true },
  { to: "/app/analyses", label: "Входящие", icon: Inbox, end: true },
  { to: "/app/analyses/new", label: "Новый анализ", icon: Plus },
  { to: "/app/repositories", label: "Репозитории", icon: FolderGit2 }
]

const ADMIN = [
  { to: "/admin/rules", label: "Правила", icon: BookOpen },
  { to: "/admin/trust", label: "Доверие", icon: ShieldCheck },
  { to: "/admin/users", label: "Пользователи", icon: Users },
  { to: "/admin/audit", label: "Аудит", icon: ScrollText },
  { to: "/admin/system", label: "Система", icon: Activity }
]

function NavItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) => cx(styles.item, isActive && styles.active)}
      aria-label={collapsed ? item.label : undefined}
    >
      <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
      {collapsed ? null : <span>{item.label}</span>}
    </NavLink>
  )
  return (
    <li>
      {collapsed ? (
        <Tooltip content={item.label} placement="right">
          {link}
        </Tooltip>
      ) : (
        link
      )}
    </li>
  )
}

export function Sidebar({ collapsed = false, onToggle, onNavigate, mobile = false }) {
  const { isAdmin } = useAuth()
  const { githubMode, version } = useConfig()
  const live = githubMode === "live"

  return (
    <aside
      className={cx(styles.sidebar, collapsed && styles.collapsed, mobile && styles.mobile)}
      aria-label="Основная навигация"
    >
      <div className={styles.brand}>
        <NavLink
          to="/app"
          className={styles.logo}
          onClick={onNavigate}
          aria-label="PRism — дашборд"
        >
          <PrismLogo withWordmark={!collapsed} />
        </NavLink>
      </div>
      <nav className={styles.nav}>
        <div className={styles.group}>
          {collapsed ? null : <p className={styles.groupTitle}>Работа</p>}
          <ul>
            {WORK.map((item) => (
              <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
          </ul>
        </div>
        {isAdmin ? (
          <div className={styles.group}>
            {collapsed ? (
              <span className={styles.divider} />
            ) : (
              <p className={styles.groupTitle}>Админка</p>
            )}
            <ul>
              {ADMIN.map((item) => (
                <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ) : null}
      </nav>
      <div className={styles.footer}>
        {collapsed ? null : (
          <div className={styles.mode}>
            <span className={cx(styles.modeDot, live && styles.modeLive)} aria-hidden="true" />
            <span className={styles.modeName}>{live ? "live" : "fixtures"}</span>
            {version ? <span className={styles.version}>v{version}</span> : null}
          </div>
        )}
        {onToggle && !mobile ? (
          <Tooltip content={collapsed ? "Развернуть меню" : "Свернуть меню"} placement="right">
            <button
              type="button"
              className={styles.toggle}
              onClick={onToggle}
              aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
              aria-expanded={!collapsed}
            >
              {collapsed ? (
                <PanelLeftOpen size={18} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={18} strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        ) : null}
      </div>
    </aside>
  )
}

export default Sidebar
