import { registerBody, z } from "@prism/shared"
import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { safeNext } from "@/auth/GuestRoute.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Input, PasswordInput } from "@/components/ui/Input.jsx"
import styles from "@/features/auth/AuthForm.module.css"
import { AuthLayout } from "@/features/auth/AuthLayout.jsx"
import { PasswordStrength } from "@/features/auth/PasswordStrength.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { useCountdown } from "@/hooks/useCountdown.js"
import { useZodForm } from "@/hooks/useZodForm.js"
import { messageFor, retryAfterSeconds } from "@/lib/errors.js"

export const registerFormSchema = z
  .object({ ...registerBody.shape, passwordConfirm: z.string() })
  .refine((values) => values.password === values.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Пароли не совпадают"
  })

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get("next"))
  const form = useZodForm(registerFormSchema, {
    name: "",
    email: "",
    password: "",
    passwordConfirm: ""
  })
  const [formError, setFormError] = useState(null)
  const countdown = useCountdown()

  const onSubmit = form.handleSubmit(async ({ passwordConfirm: _confirm, ...body }) => {
    setFormError(null)
    try {
      await register(body)
      navigate(next, { replace: true })
    } catch (error) {
      if (error?.code === "EMAIL_TAKEN") {
        form.setFieldError(
          "email",
          <>
            Этот email уже зарегистрирован ·{" "}
            <Link to="/login" className={styles.inlineLink}>
              Войти
            </Link>
          </>
        )
        return
      }
      if (error?.status === 429) {
        countdown.start(retryAfterSeconds(error, 60))
        setFormError({ code: "RATE_LIMITED" })
        return
      }
      if (!form.setServerErrors(error)) {
        setFormError(error)
      }
    }
  })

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
      pageTitle="Регистрация"
      title="Создать аккаунт"
      subtitle="Подключите репозитории и разбирайте PR по спектру сигналов"
      footer={
        <>
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate aria-label="Регистрация в PRism">
        <div className={styles.stack}>
          <Input
            label="Имя"
            autoComplete="name"
            placeholder="Как к вам обращаться"
            size="lg"
            autoFocus
            {...form.field("name")}
          />
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            size="lg"
            {...form.field("email")}
          />
          <PasswordInput
            label="Пароль"
            autoComplete="new-password"
            size="lg"
            {...form.field("password")}
          />
          <PasswordStrength value={form.values.password} />
          <PasswordInput
            label="Повтор пароля"
            autoComplete="new-password"
            size="lg"
            {...form.field("passwordConfirm")}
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
            disabled={limited && countdown.active}
          >
            Зарегистрироваться
          </Button>
          <p className={styles.note}>
            Новый аккаунт получает роль user. Роль admin выдаёт администратор.
          </p>
        </div>
      </form>
    </AuthLayout>
  )
}
