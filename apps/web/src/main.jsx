import "./styles/fonts.css"
import "./styles/tokens.css"
import "./styles/globals.css"
import "./styles/effects.css"
import { QueryClientProvider } from "@tanstack/react-query"
import { LucideProvider } from "lucide-react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { RouterProvider } from "react-router"
import { AuthProvider } from "./auth/AuthProvider.jsx"
import { ToastProvider } from "./components/ui/ToastProvider.jsx"
import { ConfigProvider } from "./config/ConfigProvider.jsx"
import { applyTheme } from "./lib/theme.js"
import { createQueryClient } from "./queryClient.js"
import { createRouter } from "./router.jsx"

applyTheme()

const queryClient = createQueryClient()
const router = createRouter()

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConfigProvider>
        <AuthProvider>
          <LucideProvider strokeWidth={1.5}>
            <ToastProvider>
              <RouterProvider router={router} />
            </ToastProvider>
          </LucideProvider>
        </AuthProvider>
      </ConfigProvider>
    </QueryClientProvider>
  </StrictMode>
)
