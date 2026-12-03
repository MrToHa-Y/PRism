import { Link } from "react-router"
import { PrismLogo } from "@/components/prism/PrismLogo.jsx"
import { RefractionBackground } from "@/components/prism/RefractionBackground.jsx"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./AuthLayout.module.css"

export function AuthLayout({ pageTitle, title, subtitle, footer, children }) {
  return (
    <div className={styles.page}>
      <PageTitle>{pageTitle}</PageTitle>
      <a href="#auth-form" className="skip-link">
        Перейти к форме
      </a>
      <aside className={styles.art}>
        <RefractionBackground variant="auth" />
        <div className={styles.artShade} aria-hidden="true" />
        <div className={styles.tagline}>
          <p className={styles.taglineTitle}>Свет не врёт.</p>
          <p className={styles.taglineText}>Объяснимый триаж пул-реквестов для open-source</p>
        </div>
      </aside>
      <main className={styles.side}>
        <div className={styles.card}>
          <Link to="/" className={styles.logo} aria-label="PRism — на главную">
            <PrismLogo />
          </Link>
          <header className={styles.header}>
            <h1 className={styles.title}>{title}</h1>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </header>
          <div id="auth-form" className={styles.body}>
            {children}
          </div>
          {footer ? <footer className={styles.footer}>{footer}</footer> : null}
        </div>
      </main>
    </div>
  )
}

export function AuthDivider({ children = "или" }) {
  return (
    <div className={styles.divider} role="separator">
      <span>{children}</span>
    </div>
  )
}

export default AuthLayout
