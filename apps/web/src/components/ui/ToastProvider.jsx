import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Toast } from "./Toast.jsx"
import styles from "./Toast.module.css"

const MAX_TOASTS = 3
const DURATION = 4000

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const counter = useRef(0)

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const show = useCallback((toast) => {
    counter.current += 1
    const id = counter.current
    const entry = { tone: "info", duration: DURATION, ...toast, id }
    setToasts((current) => [...current, entry].slice(-MAX_TOASTS))
    return id
  }, [])

  const api = useMemo(
    () => ({
      show,
      dismiss,
      success: (message, options) => show({ ...options, message, tone: "success" }),
      error: (message, options) => show({ ...options, message, tone: "danger" }),
      info: (message, options) => show({ ...options, message, tone: "info" })
    }),
    [show, dismiss]
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <section className={styles.region} aria-label="Уведомления">
          <ol className={styles.stack}>
            {toasts.map((toast) => (
              <Toast key={toast.id} {...toast} onDismiss={() => dismiss(toast.id)} />
            ))}
          </ol>
        </section>,
        document.body
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error("useToast вызван вне ToastProvider")
  }
  return context
}

export default ToastProvider
