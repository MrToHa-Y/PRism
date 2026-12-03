import { useContext } from "react"
import { ConfigContext } from "@/config/ConfigProvider.jsx"

export function useConfig() {
  const context = useContext(ConfigContext)
  if (!context) {
    throw new Error("useConfig вызван вне ConfigProvider")
  }
  return context
}
