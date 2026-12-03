import { Suspense, useEffect } from "react"
import { Outlet, ScrollRestoration } from "react-router"
import { ErrorBoundary } from "./components/layout/ErrorBoundary.jsx"
import { FullScreenLoader } from "./components/layout/FullScreenLoader.jsx"
import { applyTheme } from "./lib/theme.js"

export default function App() {
  useEffect(() => {
    applyTheme()
  }, [])

  return (
    <ErrorBoundary>
      <Suspense fallback={<FullScreenLoader />}>
        <Outlet />
      </Suspense>
      <ScrollRestoration />
    </ErrorBoundary>
  )
}
