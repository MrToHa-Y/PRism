import { createTrustBody, updateTrustBody } from "@prism/shared"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { qk } from "@/api/queryKeys.js"
import { createTrust, updateTrust } from "@/api/trust.js"
import { Button } from "@/components/ui/Button.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { Modal } from "@/components/ui/Modal.jsx"
import { SegmentedControl } from "@/components/ui/SegmentedControl.jsx"
import { Textarea } from "@/components/ui/Textarea.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { useZodForm } from "@/hooks/useZodForm.js"
import { messageFor } from "@/lib/errors.js"
import styles from "./Trust.module.css"

export const TRUST_OPTIONS = [
  { value: "VOUCHED", label: "Поручиться" },
  { value: "DENOUNCED", label: "Заблокировать" }
]

export const TRUST_HINT = {
  VOUCHED: "Сигналы категории «Автор» не учитываются в скоре его PR",
  DENOUNCED: "Скор любого PR автора будет равен 100, вердикт SLOP"
}

export function trustErrorMessage(error) {
  if (!error) {
    return null
  }
  if (error.status === 409) {
    return "Для этого логина уже есть запись в списке доверия"
  }
  if (error.status === 404) {
    return "Пользователь GitHub с таким логином не найден"
  }
  return messageFor(error)
}

export function TrustModal({ open, onClose, entry, login, status = "VOUCHED", onSaved }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const editing = Boolean(entry)
  const form = useZodForm(editing ? updateTrustBody : createTrustBody, {
    ...(editing ? {} : { login: login ?? "" }),
    status: entry?.status ?? status,
    reason: entry?.reason ?? ""
  })
  const save = useMutation({
    mutationFn: (values) => (editing ? updateTrust(entry.id, values) : createTrust(values)),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: qk.trust.all() })
      queryClient.invalidateQueries({ queryKey: ["contributors"] })
      toast.success(editing ? "Запись обновлена" : "Запись добавлена в список доверия")
      onSaved?.(data)
      onClose()
    },
    onError: (error) => form.setServerErrors(error)
  })
  const submit = form.handleSubmit((values) => save.mutateAsync(values).catch(() => {}))
  const serverError = save.error && save.error.code !== "VALIDATION_ERROR" ? save.error : null
  const currentStatus = form.values.status

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Изменить запись · ${entry.login}` : "Добавить в список доверия"}
      description="Запись действует на все будущие анализы автора и попадает в аудит"
      footer={
        <div className={styles.modalActions}>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button
            variant={currentStatus === "DENOUNCED" ? "danger" : "primary"}
            type="submit"
            form="trust-form"
            loading={save.isPending}
          >
            {editing ? "Сохранить" : currentStatus === "DENOUNCED" ? "Заблокировать" : "Поручиться"}
          </Button>
        </div>
      }
    >
      <form id="trust-form" className={styles.form} onSubmit={submit} noValidate>
        {editing ? null : (
          <Input
            label="Логин GitHub"
            mono
            autoComplete="off"
            spellCheck={false}
            readOnly={Boolean(login)}
            placeholder="octocat"
            {...form.field("login")}
          />
        )}
        <div className={styles.field}>
          <span className={styles.label}>Статус</span>
          <SegmentedControl
            label="Статус доверия"
            items={TRUST_OPTIONS}
            value={currentStatus}
            onChange={(value) => form.setField("status", value)}
          />
          <p className={styles.hint}>{TRUST_HINT[currentStatus]}</p>
        </div>
        <Textarea
          label="Причина"
          hint="Обязательно, от 3 до 300 символов. Видна администраторам и в аудите"
          maxLength={300}
          minRows={3}
          {...form.field("reason")}
        />
        {serverError ? (
          <InlineAlert tone="danger">{trustErrorMessage(serverError)}</InlineAlert>
        ) : null}
      </form>
    </Modal>
  )
}

export default TrustModal
