import { Component } from "react"
import { useRouteError } from "react-router"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyIllustration } from "@/components/ui/EmptyState.jsx"
import styles from "./ErrorBoundary.module.css"

function isChunkError(error) {
  const text = String(error?.message ?? "")
  return /dynamically imported module|Failed to fetch|Importing a module script failed/i.test(text)
}

export function CrashScreen({ error, onReset }) {
  const chunk = isChunkError(error)
  return (
    <main className={styles.root} role="alert">
      <EmptyIllustration broken />
      <h1 className={styles.title}>{chunk ? "Вышла новая версия PRism" : "Луч оборвался"}</h1>
      <p className={styles.text}>
        {chunk
          ? "Обновите страницу, чтобы загрузить свежие файлы."
          : "Что-то пошло не так при отрисовке страницы. Попробуйте ещё раз — если ошибка повторится, вернитесь на главную."}
      </p>
      {error?.requestId ? (
        <p className={styles.request}>
          requestId <span>{error.requestId}</span>
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button
          variant="primary"
          spectral={false}
          onClick={() => (chunk ? window.location.reload() : onReset?.())}
        >
          {chunk ? "Обновить страницу" : "Повторить"}
        </Button>
        <Button variant="ghost" href="/">
          На главную
        </Button>
      </div>
    </main>
  )
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
    this.reset = () => this.setState({ error: null })
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return this.props.fallback ?? <CrashScreen error={this.state.error} onReset={this.reset} />
    }
    return this.props.children
  }
}

export function RouteErrorElement() {
  const error = useRouteError()
  return <CrashScreen error={error} onReset={() => window.location.reload()} />
}

export default ErrorBoundary
