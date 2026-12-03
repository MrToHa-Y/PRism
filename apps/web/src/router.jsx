import { lazy } from "react"
import { createBrowserRouter } from "react-router"
import App from "./App.jsx"
import { GuestRoute } from "./auth/GuestRoute.jsx"
import { ProtectedRoute } from "./auth/ProtectedRoute.jsx"
import { RoleRoute } from "./auth/RoleRoute.jsx"
import { AppShell } from "./components/layout/AppShell.jsx"
import { AnalysisCrumb, RepositoryCrumb } from "./components/layout/EntityCrumb.jsx"
import { RouteErrorElement } from "./components/layout/ErrorBoundary.jsx"
import { PublicLayout } from "./components/layout/PublicLayout.jsx"

const LandingPage = lazy(() => import("./pages/public/LandingPage.jsx"))
const DemoReportPage = lazy(() => import("./pages/public/DemoReportPage.jsx"))
const RulesCatalogPage = lazy(() => import("./pages/public/RulesCatalogPage.jsx"))
const LoginPage = lazy(() => import("./pages/public/LoginPage.jsx"))
const RegisterPage = lazy(() => import("./pages/public/RegisterPage.jsx"))
const DashboardPage = lazy(() => import("./pages/app/DashboardPage.jsx"))
const AnalysesPage = lazy(() => import("./pages/app/AnalysesPage.jsx"))
const NewAnalysisPage = lazy(() => import("./pages/app/NewAnalysisPage.jsx"))
const AnalysisReportPage = lazy(() => import("./pages/app/AnalysisReportPage.jsx"))
const RepositoriesPage = lazy(() => import("./pages/app/RepositoriesPage.jsx"))
const RepositoryPage = lazy(() => import("./pages/app/RepositoryPage.jsx"))
const ContributorPage = lazy(() => import("./pages/app/ContributorPage.jsx"))
const SettingsPage = lazy(() => import("./pages/app/SettingsPage.jsx"))
const AdminRulesPage = lazy(() => import("./pages/admin/AdminRulesPage.jsx"))
const AdminTrustPage = lazy(() => import("./pages/admin/AdminTrustPage.jsx"))
const AdminUsersPage = lazy(() => import("./pages/admin/AdminUsersPage.jsx"))
const AdminAuditPage = lazy(() => import("./pages/admin/AdminAuditPage.jsx"))
const AdminSystemPage = lazy(() => import("./pages/admin/AdminSystemPage.jsx"))
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"))

export const routes = [
  {
    element: <App />,
    errorElement: <RouteErrorElement />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <LandingPage /> },
          { path: "demo/:id", element: <DemoReportPage /> },
          { path: "rules", element: <RulesCatalogPage /> }
        ]
      },
      {
        element: <GuestRoute />,
        children: [
          { path: "login", element: <LoginPage /> },
          { path: "register", element: <RegisterPage /> }
        ]
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                path: "app",
                handle: { crumb: "Кабинет" },
                children: [
                  { index: true, element: <DashboardPage />, handle: { crumb: "Дашборд" } },
                  {
                    path: "analyses",
                    handle: { crumb: "Входящие" },
                    children: [
                      { index: true, element: <AnalysesPage /> },
                      {
                        path: "new",
                        element: <NewAnalysisPage />,
                        handle: { crumb: "Новый анализ" }
                      },
                      {
                        path: ":id",
                        element: <AnalysisReportPage />,
                        handle: { crumb: (match) => <AnalysisCrumb id={match.params.id} /> }
                      }
                    ]
                  },
                  {
                    path: "repositories",
                    handle: { crumb: "Репозитории" },
                    children: [
                      { index: true, element: <RepositoriesPage /> },
                      {
                        path: ":id",
                        element: <RepositoryPage />,
                        handle: { crumb: (match) => <RepositoryCrumb id={match.params.id} /> }
                      }
                    ]
                  },
                  {
                    path: "contributors/:login",
                    element: <ContributorPage />,
                    handle: { crumb: (match) => match.params.login }
                  },
                  { path: "settings", element: <SettingsPage />, handle: { crumb: "Настройки" } }
                ]
              },
              {
                path: "admin",
                element: <RoleRoute role="ADMIN" />,
                handle: { crumb: "Админка" },
                children: [
                  { path: "rules", element: <AdminRulesPage />, handle: { crumb: "Правила" } },
                  { path: "trust", element: <AdminTrustPage />, handle: { crumb: "Доверие" } },
                  { path: "users", element: <AdminUsersPage />, handle: { crumb: "Пользователи" } },
                  { path: "audit", element: <AdminAuditPage />, handle: { crumb: "Аудит" } },
                  { path: "system", element: <AdminSystemPage />, handle: { crumb: "Система" } }
                ]
              }
            ]
          }
        ]
      },
      { path: "*", element: <NotFoundPage /> }
    ]
  }
]

export function createRouter() {
  return createBrowserRouter(routes)
}
