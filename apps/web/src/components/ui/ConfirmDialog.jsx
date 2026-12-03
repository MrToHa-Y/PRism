import { useEffect, useState } from "react"
import { Button } from "./Button.jsx"
import { Input } from "./Input.jsx"
import { Modal } from "./Modal.jsx"
import styles from "./ConfirmDialog.module.css"

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  consequences,
  confirmLabel = "Подтвердить",
  cancelLabel = "Отмена",
  danger = false,
  confirmText,
  loading = false
}) {
  const [typed, setTyped] = useState("")

  useEffect(() => {
    if (!open) {
      setTyped("")
    }
  }, [open])

  const locked = Boolean(confirmText) && typed.trim() !== confirmText

  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      dismissible={!loading}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            spectral={false}
            onClick={onConfirm}
            disabled={locked}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {consequences || confirmText ? (
        <div className={styles.content}>
          {consequences ? <div className={styles.consequences}>{consequences}</div> : null}
          {confirmText ? (
            <Input
              label={
                <>
                  Введите <span className={styles.code}>{confirmText}</span>, чтобы подтвердить
                </>
              }
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              mono
              data-autofocus
            />
          ) : null}
        </div>
      ) : null}
    </Modal>
  )
}

export default ConfirmDialog
