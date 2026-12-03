import { Navigate, Outlet, useLocation, useNavigate } from "react-router"
import { FullScreenLoader } from "@/components/layout/FullScreenLoader.jsx"
import { RefractionBackground } from "@/components/prism/RefractionBackground.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { Modal } from "@/components/ui/Modal.jsx"
import { useAuth } from "@/hooks/useAuth.js"

export function loginPath(location) {
  const next = `${location.pathname}${location.search}${location.hash}`
  return `/login?next=${encodeURIComponent(next)}`
}

export function SessionExpired({ to }) {
  const navigate = useNavigate()
  const goLogin = () => navigate(to, { replace: true })
  return (
    <>
      <RefractionBackground variant="void" />
      <Modal
        open
        onClose={goLogin}
        size="sm"
        title="Сессия истекла"
        description="Войдите снова — вы вернётесь на эту же страницу"
        footer={
          <Button variant="primary" onClick={goLogin}>
            Войти
          </Button>
        }
      />
    </>
  )
}

export function ProtectedRoute({ children }) {
  const { status, signedOut, expired } = useAuth()
  const location = useLocation()
  if (status === "loading") {
    return <FullScreenLoader />
  }
  if (status !== "authenticated" && expired) {
    return <SessionExpired to={loginPath(location)} />
  }
  if (status !== "authenticated") {
    return <Navigate to={signedOut ? "/login" : loginPath(location)} replace />
  }
  return children ?? <Outlet />
}

export default ProtectedRoute
