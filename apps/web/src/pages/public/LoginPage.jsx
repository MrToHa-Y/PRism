import { loginBody, z } from "@prism/shared"
import { UserRound } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { safeNext } from "@/auth/GuestRoute.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Input, PasswordInput } from "@/components/ui/Input.jsx"
import styles from "@/features/auth/AuthForm.module.css"
import { AuthDivider, AuthLayout } from "@/features/auth/AuthLayout.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useConfig } from "@/hooks/useConfig.js"
import { useCountdown } from "@/hooks/useCountdown.js"
import { useZodForm } from "@/hooks/useZodForm.js"
import { messageFor, retryAfterSeconds } from "@/lib/errors.js"

export const loginFormSchema = loginBody.extend({
  password: z
    .string()
    .min(1, { message: "Введите пароль" })
    .max(72, { message: "Пароль — до 72 символов" })
})

export default function LoginPage() {
  const { login, demoLogin, expired } = useAuth()
  const { demoMode, flags } = useConfig()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get("next"))
  const form = useZodForm(loginFormSchema, { email: "", password: "" })
  const [formError, setFormError] = useState(null)
  const [demoPending, setDemoPending] = useState(false)
  const countdown = useCountdown()
  const showDemo = demoMode || flags.DEMO_MODE

  const handleError = (error) => {
    if (error?.status === 429) {
      countdown.start(retryAfterSeconds(error, 60))
      setFormError({ code: "RATE_LIMITED" })
      return
    }
    if (form.setServerErrors(error)) {
      setFormError(null)
      return
    }
    setFormError(error?.status === 401 ? { code: "INVALID_CREDENTIALS" } : error)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    try {
      await login(values)
      navigate(next, { replace: true })
    } catch (error) {
      handleError(error)
    }
  })

  const onDemo = async () => {
    setFormError(null)
    setDemoPending(true)
    try {
      await demoLogin()
      navigate(next, { replace: true })
    } catch (error) {
      handleError(error)
    } finally {
      setDemoPending(false)
    }
  }

  const limited = formError?.code === "RATE_LIMITED"
  const alertText = limited
    ? countdown.active
      ? `Слишком много попыток. Попробуйте через ${countdown.remaining} с`
      : "Можно попробовать снова"
    : formError
      ? messageFor(formError)
      : null

  return (
    <AuthLayout
      pageTitle="Вход"
      title="С возвращением"
      subtitle="Войдите, чтобы разобрать входящие PR"
      footer={
        <>
          Нет аккаунта?{" "}
          <Link
            to={params.get("next") ? `/register?next=${encodeURIComponent(next)}` : "/register"}
          >
            Зарегистрироваться
          </Link>
        </>
      }
    >
      {expired && !formError ? (
        <InlineAlert tone="info">
          Сессия истекла. Войдите снова — вы вернётесь на ту же страницу.
        </InlineAlert>
      ) : null}
      <form onSubmit={onSubmit} noValidate aria-label="Вход в PRism">
        <div className={styles.stack}>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="maintainer@prism.local"
            size="lg"
            autoFocus
            {...form.field("email")}
          />
          <PasswordInput
            label="Пароль"
            autoComplete="current-password"
            size="lg"
            {...form.field("password")}
          />
          {alertText ? (
            <InlineAlert tone={limited && !countdown.active ? "info" : "danger"}>
              <span aria-live="polite">{alertText}</span>
            </InlineAlert>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            spectral={false}
            size="lg"
            fullWidth
            loading={form.submitting}
            disabled={(limited && countdown.active) || demoPending}
          >
            Войти
          </Button>
        </div>
      </form>
      {showDemo ? (
        <>
          <AuthDivider />
          <Button
            size="lg"
            fullWidth
            iconLeft={<UserRound strokeWidth={1.5} />}
            onClick={onDemo}
            loading={demoPending}
            disabled={form.submitting || (limited && countdown.active)}
          >
            Войти как демо-мейнтейнер
          </Button>
        </>
      ) : null}
    </AuthLayout>
  )
}
