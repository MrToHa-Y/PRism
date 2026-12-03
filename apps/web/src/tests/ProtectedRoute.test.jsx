import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useLocation } from "react-router"
import { describe, expect, it } from "vitest"
import { GuestRoute } from "@/auth/GuestRoute.jsx"
import { ProtectedRoute } from "@/auth/ProtectedRoute.jsx"
import { RoleRoute } from "@/auth/RoleRoute.jsx"
import { ADMIN, makeAuth, renderWithProviders, USER } from "./renderWithProviders.jsx"

function LoginProbe() {
  const location = useLocation()
  return <p data-testid="login">{`${location.pathname}${location.search}`}</p>
}

const routes = [
  { path: "/login", element: <GuestRoute />, children: [{ index: true, element: <LoginProbe /> }] },
  {
    element: <ProtectedRoute />,
    children: [
      { path: "/app", element: <p>Кабинет</p> },
      { path: "/app/analyses", element: <p>Входящие</p> },
      {
        path: "/admin",
        element: <RoleRoute role="ADMIN" />,
        children: [{ path: "users", element: <p>Пользователи</p> }]
      }
    ]
  }
]

describe("ProtectedRoute", () => {
  it("sends a guest to /login with next", async () => {
    renderWithProviders(routes, { initialEntries: ["/app/analyses?verdict=SLOP"] })
    expect(await screen.findByTestId("login")).toHaveTextContent(
      `/login?next=${encodeURIComponent("/app/analyses?verdict=SLOP")}`
    )
  })

  it("shows the session expired dialog and returns to the same page after login", async () => {
    const user = userEvent.setup()
    renderWithProviders(routes, {
      initialEntries: ["/app/analyses"],
      auth: makeAuth({ status: "guest", user: null, expired: true })
    })
    expect(await screen.findByRole("dialog", { name: "Сессия истекла" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Войти" }))
    expect(await screen.findByTestId("login")).toHaveTextContent(
      `/login?next=${encodeURIComponent("/app/analyses")}`
    )
  })

  it("sends to plain /login after an explicit logout", async () => {
    renderWithProviders(routes, {
      initialEntries: ["/admin/users"],
      auth: makeAuth({ signedOut: true })
    })
    expect(await screen.findByTestId("login")).toHaveTextContent(/^\/login$/)
  })

  it("lets an authenticated user into the app", async () => {
    renderWithProviders(routes, { initialEntries: ["/app"], auth: makeAuth({ user: USER }) })
    expect(await screen.findByText("Кабинет")).toBeInTheDocument()
  })

  it("shows a loader while the session is being restored", () => {
    renderWithProviders(routes, { initialEntries: ["/app"], auth: makeAuth({ status: "loading" }) })
    expect(screen.getByRole("status")).toBeInTheDocument()
    expect(screen.queryByText("Кабинет")).not.toBeInTheDocument()
  })

  it("answers 403 to a USER on /admin/*", async () => {
    renderWithProviders(routes, {
      initialEntries: ["/admin/users"],
      auth: makeAuth({ user: USER })
    })
    expect(await screen.findByRole("heading", { name: "Свет не проходит" })).toBeInTheDocument()
    expect(screen.queryByText("Пользователи")).not.toBeInTheDocument()
  })

  it("lets an ADMIN into /admin/*", async () => {
    renderWithProviders(routes, {
      initialEntries: ["/admin/users"],
      auth: makeAuth({ user: ADMIN })
    })
    expect(await screen.findByText("Пользователи")).toBeInTheDocument()
  })

  it("sends a logged-in user away from /login to next", async () => {
    renderWithProviders([...routes, { path: "/app/settings", element: <p>Настройки</p> }], {
      initialEntries: ["/login?next=%2Fapp%2Fsettings"],
      auth: makeAuth({ user: USER })
    })
    expect(await screen.findByText("Настройки")).toBeInTheDocument()
  })

  it("ignores an external next", async () => {
    renderWithProviders(routes, {
      initialEntries: ["/login?next=%2F%2Fevil.example"],
      auth: makeAuth({ user: USER })
    })
    expect(await screen.findByText("Кабинет")).toBeInTheDocument()
  })
})
