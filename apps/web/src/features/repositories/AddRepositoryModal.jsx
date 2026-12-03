import { createRepositoryBody } from "@prism/shared"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { qk } from "@/api/queryKeys.js"
import { createRepository } from "@/api/repositories.js"
import { Button } from "@/components/ui/Button.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { Modal } from "@/components/ui/Modal.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { useZodForm } from "@/hooks/useZodForm.js"
import { messageFor } from "@/lib/errors.js"
import styles from "./Repositories.module.css"

export function addRepositoryError(error) {
  if (!error) {
    return null
  }
  if (error.status === 404) {
    return "Репозиторий не найден на GitHub или он приватный"
  }
  if (error.status === 409) {
    return "Этот репозиторий уже подключён"
  }
  return messageFor(error)
}

export function AddRepositoryModal({ open, onClose, onCreated }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const form = useZodForm(createRepositoryBody, { fullName: "" })
  const create = useMutation({
    mutationFn: (body) => createRepository(body),
    onSuccess: (repository) => {
      queryClient.invalidateQueries({ queryKey: qk.repositories.all() })
      toast.success(`Репозиторий ${repository.fullName} добавлен`)
      onCreated?.(repository)
      onClose()
    },
    onError: (error) => form.setServerErrors(error)
  })
  const submit = form.handleSubmit((values) => create.mutateAsync(values).catch(() => {}))
  const serverError = create.error && create.error.code !== "VALIDATION_ERROR" ? create.error : null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Добавить репозиторий вручную"
      description="Для режима без GitHub App: анализы запускаются по ссылке на PR, вебхуков нет"
      footer={
        <div className={styles.modalActions}>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" type="submit" form="add-repository" loading={create.isPending}>
            Добавить
          </Button>
        </div>
      }
    >
      <form id="add-repository" className={styles.modalForm} onSubmit={submit} noValidate>
        <Input
          label="Репозиторий"
          placeholder="owner/name"
          hint="Например, openfield/tinyparse"
          mono
          autoFocus
          autoComplete="off"
          spellCheck={false}
          {...form.field("fullName")}
        />
        {serverError ? (
          <InlineAlert tone="danger">{addRepositoryError(serverError)}</InlineAlert>
        ) : null}
      </form>
    </Modal>
  )
}

export default AddRepositoryModal
