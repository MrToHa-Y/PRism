import { Suspense, useEffect, useState } from "react"
import { Link, NavLink, Outlet } from "react-router"
import { PrismLogo } from "@/components/prism/PrismLogo.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useDemoLink } from "@/hooks/useDemoLink.js"
import { cx } from "@/lib/cx.js"
import styles from "./PublicLayout.module.css"
import { ErrorBoundary } from "./ErrorBoundary.jsx"
import { PageLoader } from "./PageLoader.jsx"

function useScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > threshold)
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [threshold])
  return scrolled
}

export function PublicHeader() {
  const { status } = useAuth()
  const authed = status === "authenticated"
  const pending = status === "loading"
  const demoLink = useDemoLink()
  const scrolled = useScrolled()
  const links = [
    { to: "/rules", label: "Правила" },
    { to: demoLink, label: "Демо", match: "/demo" }
  ]
  return (
    <header className={cx(styles.header, scrolled && styles.scrolled)}>
      <div className={styles.headerInner}>
        <Link to="/" className={styles.logo} aria-label="PRism — на главную">
          <PrismLogo />
        </Link>
        <nav className={styles.nav} aria-label="Разделы">
          <Link to="/#how" className={styles.link}>
            Как работает
          </Link>
          {links.map((link) => (
            <NavLink
              key={link.label}
              to={link.to}
              className={({ isActive }) => cx(styles.link, isActive && styles.active)}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.actions} aria-busy={pending || undefined}>
          {pending ? null : authed ? (
            <Button size="sm" to="/app">
              Открыть кабинет
            </Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" to="/login">
                Войти
              </Button>
              <Button size="sm" to="/register">
                Начать
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <PrismLogo size="sm" />
          <p>Объяснимый триаж пул-реквестов для open-source</p>
        </div>
        <ul className={styles.footerLinks}>
          <li>
            <Link to="/rules">Правила</Link>
          </li>
          <li>
            <a href="/api/docs">Документация API</a>
          </li>
        </ul>
        <p className={styles.footerNote}>Курсовая работа · Хекслет Колледж 2026 · Сделано MrToHa</p>
      </div>
    </footer>
  )
}

export function PublicLayout() {
  return (
    <div className={styles.root}>
      <a href="#main" className="skip-link">
        Перейти к содержимому
      </a>
      <PublicHeader />
      <main id="main" className={styles.main} tabIndex={-1}>
        <ErrorBoundary>
          <Suspense fallback={<PageLoader contained />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <PublicFooter />
    </div>
  )
}

export default PublicLayout
