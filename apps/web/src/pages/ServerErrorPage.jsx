import { RotateCw } from "lucide-react"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyIllustration } from "@/components/ui/EmptyState.jsx"
import styles from "./StatusScreen.module.css"
import { PageTitle } from "./StubPage.jsx"
import { StatusScreen } from "./StatusScreen.jsx"

export default function ServerErrorPage({ requestId, onRetry }) {
  return (
    <>
      <PageTitle>Ошибка сервера</PageTitle>
      <StatusScreen
        art={<EmptyIllustration broken />}
        title="Что-то погасло"
        text={
          <>
            Мы уже записали ошибку.
            {requestId ? (
              <span className={styles.request}>
                <br />
                requestId <code>{requestId}</code>
              </span>
            ) : null}
          </>
        }
        actions={
          <Button
            iconLeft={<RotateCw strokeWidth={1.5} />}
            onClick={onRetry ?? (() => window.location.reload())}
          >
            Повторить
          </Button>
        }
      />
    </>
  )
}
