import { Button } from "@/components/ui/Button.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import { StatusScreen } from "./StatusScreen.jsx"

export default function NotFoundPage() {
  const { status } = useAuth()
  return (
    <>
      <PageTitle>Страница не найдена</PageTitle>
      <StatusScreen
        code="404"
        title="Луч ушёл в пустоту"
        text="Такой страницы нет, или её переместили."
        actions={
          <>
            <Button variant="primary" spectral={false} to="/">
              На главную
            </Button>
            {status === "authenticated" ? (
              <Button variant="ghost" to="/app/analyses">
                Во Входящие
              </Button>
            ) : null}
          </>
        }
      />
    </>
  )
}
