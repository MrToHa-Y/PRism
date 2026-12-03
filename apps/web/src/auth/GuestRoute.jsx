import { Navigate, Outlet, useSearchParams } from "react-router"
import { FullScreenLoader } from "@/components/layout/FullScreenLoader.jsx"
import { useAuth } from "@/hooks/useAuth.js"

export function safeNext(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/app"
  }
  return value
}

export function GuestRoute({ children }) {
  const { status } = useAuth()
  const [params] = useSearchParams()
  if (status === "loading") {
    return <FullScreenLoader />
  }
  if (status === "authenticated") {
    return <Navigate to={safeNext(params.get("next"))} replace />
  }
  return children ?? <Outlet />
}

export default GuestRoute
