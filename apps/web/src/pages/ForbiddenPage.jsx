import { useNavigate } from "react-router"
import { Button } from "@/components/ui/Button.jsx"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import { BlockedPrism, StatusScreen } from "./StatusScreen.jsx"

const TEXT = {
  role: "Этот раздел доступен только администратору. Роль admin выдаёт администратор PRism.",
  analysis: "У вас нет доступа к этому анализу. Его видит только владелец и администратор.",
  repository:
    "У вас нет доступа к этому репозиторию. Его настройки видит только владелец и администратор."
}

export default function ForbiddenPage({ reason = "analysis", fullScreen = false }) {
  const navigate = useNavigate()
  return (
    <>
      <PageTitle>Нет доступа</PageTitle>
      <StatusScreen
        fullScreen={fullScreen}
        art={<BlockedPrism />}
        title="Свет не проходит"
        text={TEXT[reason] ?? TEXT.analysis}
        actions={
          <>
            <Button onClick={() => navigate(-1)}>Назад</Button>
            <Button variant="ghost" to="/app">
              На дашборд
            </Button>
          </>
        }
      />
    </>
  )
}
