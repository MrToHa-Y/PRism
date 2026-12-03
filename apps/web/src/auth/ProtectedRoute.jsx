import { Navigate, Outlet, useLocation } from "react-router"
import { FullScreenLoader } from "@/components/layout/FullScreenLoader.jsx"
import { useAuth } from "@/hooks/useAuth.js"

export function loginPath(location) {
  const next = `${location.pathname}${location.search}${location.hash}`
  return `/login?next=${encodeURIComponent(next)}`
}

export function ProtectedRoute({ children }) {
  const { status, signedOut } = useAuth()
  const location = useLocation()
  if (status === "loading") {
    return <FullScreenLoader />
  }
  if (status !== "authenticated") {
    return <Navigate to={signedOut ? "/login" : loginPath(location)} replace />
  }
  return children ?? <Outlet />
}

export default ProtectedRoute
