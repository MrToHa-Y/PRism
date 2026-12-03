import { Link, useMatches } from "react-router"
import styles from "./Breadcrumbs.module.css"

export function Breadcrumbs() {
  const matches = useMatches()
  const crumbs = matches
    .filter((match) => match.handle?.crumb)
    .map((match) => ({
      id: match.id,
      to: match.pathname,
      label:
        typeof match.handle.crumb === "function" ? match.handle.crumb(match) : match.handle.crumb
    }))
  if (!crumbs.length) {
    return null
  }
  return (
    <nav aria-label="Навигационная цепочка" className={styles.root}>
      <ol>
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1
          return (
            <li key={crumb.id}>
              {last ? (
                <span aria-current="page" className={styles.current}>
                  {crumb.label}
                </span>
              ) : (
                <>
                  <Link to={crumb.to} className={styles.link}>
                    {crumb.label}
                  </Link>
                  <span className={styles.separator} aria-hidden="true">
                    /
                  </span>
                </>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default Breadcrumbs
