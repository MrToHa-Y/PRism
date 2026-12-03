import { Monitor } from "lucide-react"
import { Outlet } from "react-router"
import { useAuth } from "@/hooks/useAuth.js"
import ForbiddenPage from "@/pages/ForbiddenPage.jsx"
import styles from "./RoleRoute.module.css"

export function RoleRoute({ role = "ADMIN", children }) {
  const { user } = useAuth()
  if (user?.role !== role) {
    return <ForbiddenPage reason="role" />
  }
  return (
    <>
      <div className={styles.narrow} role="note">
        <Monitor size={24} strokeWidth={1.5} aria-hidden="true" />
        <p>Админка доступна на экране от 1024 px</p>
      </div>
      <div className={styles.area}>{children ?? <Outlet />}</div>
    </>
  )
}

export default RoleRoute
