import { Suspense, useCallback, useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router"
import { RefractionBackground } from "@/components/prism/RefractionBackground.jsx"
import { CommandPalette } from "@/components/ui/CommandPalette.jsx"
import { useHotkeys } from "@/hooks/useHotkeys.js"
import { cx } from "@/lib/cx.js"
import styles from "./AppShell.module.css"
import { ErrorBoundary } from "./ErrorBoundary.jsx"
import { PageLoader } from "./PageLoader.jsx"
import { Sidebar } from "./Sidebar.jsx"
import { Topbar } from "./Topbar.jsx"

const COLLAPSE_KEY = "prism:sidebar-collapsed"

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1"
  } catch {
    return false
  }
}

export function AppShell() {
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const toggle = useCallback(() => {
    setCollapsed((value) => {
      const next = !value
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0")
      } catch {
        return next
      }
      return next
    })
  }, [])

  useHotkeys({ "mod+k": () => setPaletteOpen((value) => !value) })

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) {
      return undefined
    }
    const onKey = (event) => event.key === "Escape" && setMenuOpen(false)
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [menuOpen])

  return (
    <div className={cx(styles.shell, collapsed && styles.collapsed)}>
      <a href="#main" className="skip-link">
        Перейти к содержимому
      </a>
      <RefractionBackground variant="app" />
      <div className={styles.sidebar}>
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </div>
      {menuOpen ? (
        <div className={styles.drawer} role="dialog" aria-modal="true" aria-label="Меню">
          <div
            className={styles.drawerBackdrop}
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div className={styles.drawerPanel}>
            <Sidebar mobile onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      ) : null}
      <div className={styles.main}>
        <Topbar onOpenPalette={() => setPaletteOpen(true)} onOpenMenu={() => setMenuOpen(true)} />
        <main id="main" className={styles.content} tabIndex={-1}>
          <ErrorBoundary key={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}

export default AppShell
