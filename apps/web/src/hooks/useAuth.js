import { useContext } from "react"
import { AuthContext } from "@/auth/AuthProvider.jsx"

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth вызван вне AuthProvider")
  }
  return context
}
