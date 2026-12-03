import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client.js"
import LoginPage from "@/pages/public/LoginPage.jsx"
import { makeAuth, makeConfig, renderWithProviders, USER } from "./renderWithProviders.jsx"

function setup({ auth = makeAuth(), config = makeConfig(), initialEntries = ["/login"] } = {}) {
  const user = userEvent.setup()
  const view = renderWithProviders(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/app", element: <p>Кабинет</p> },
      { path: "/app/analyses", element: <p>Входящие</p> }
    ],
    { auth, config, initialEntries }
  )
  return { user, ...view }
}

describe("LoginPage", () => {
  it("shows Zod errors under the fields", async () => {
    const { user, auth } = setup()
    await user.click(screen.getByRole("button", { name: "Войти" }))
    expect(await screen.findByText("Некорректный email")).toBeInTheDocument()
    expect(screen.getByText("Введите пароль")).toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true")
    expect(auth.login).not.toHaveBeenCalled()
  })

  it("shows the general text on 401 without saying which field is wrong", async () => {
    const auth = makeAuth({
      login: vi
        .fn()
        .mockRejectedValue(new ApiError({ status: 401, code: "INVALID_CREDENTIALS", message: "x" }))
    })
    const { user } = setup({ auth })
    await user.type(screen.getByLabelText("Email"), "maintainer@prism.local")
    await user.type(screen.getByLabelText("Пароль"), "wrong-password")
    await user.click(screen.getByRole("button", { name: "Войти" }))
    expect(await screen.findByText("Неверный email или пароль")).toBeInTheDocument()
    expect(auth.login).toHaveBeenCalledWith({
      email: "maintainer@prism.local",
      password: "wrong-password"
    })
  })

  it("counts down after 429", async () => {
    const auth = makeAuth({
      login: vi
        .fn()
        .mockRejectedValue(new ApiError({ status: 429, code: "RATE_LIMITED", retryAfter: 60 }))
    })
    const { user } = setup({ auth })
    await user.type(screen.getByLabelText("Email"), "maintainer@prism.local")
    await user.type(screen.getByLabelText("Пароль"), "secret123")
    await user.click(screen.getByRole("button", { name: "Войти" }))
    expect(
      await screen.findByText("Слишком много попыток. Попробуйте через 60 с")
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Войти" })).toBeDisabled()
  })

  it("goes to next after a successful login", async () => {
    const auth = makeAuth({ login: vi.fn().mockResolvedValue(USER) })
    const { user } = setup({ auth, initialEntries: ["/login?next=%2Fapp%2Fanalyses"] })
    await user.type(screen.getByLabelText("Email"), "maintainer@prism.local")
    await user.type(screen.getByLabelText("Пароль"), "Demo12345!")
    await user.click(screen.getByRole("button", { name: "Войти" }))
    expect(await screen.findByText("Входящие")).toBeInTheDocument()
  })

  it("shows the demo button only in demo mode", async () => {
    const { unmount } = setup()
    expect(screen.queryByRole("button", { name: /демо-мейнтейнер/ })).not.toBeInTheDocument()
    unmount()
    const auth = makeAuth({ demoLogin: vi.fn().mockResolvedValue(USER) })
    const { user } = setup({
      auth,
      config: makeConfig({ demoMode: true, flags: { DEMO_MODE: true } })
    })
    await user.click(screen.getByRole("button", { name: /демо-мейнтейнер/ }))
    await waitFor(() => expect(auth.demoLogin).toHaveBeenCalledTimes(1))
    expect(await screen.findByText("Кабинет")).toBeInTheDocument()
  })

  it("toggles password visibility", async () => {
    const { user } = setup()
    const input = screen.getByLabelText("Пароль")
    expect(input).toHaveAttribute("type", "password")
    await user.click(screen.getByRole("button", { name: "Показать пароль" }))
    expect(input).toHaveAttribute("type", "text")
  })
})
