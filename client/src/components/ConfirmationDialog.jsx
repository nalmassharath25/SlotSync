import { useEffect, useRef } from 'react'

export default function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Go back',
  busy = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined

    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [open])

  if (!open) return null

  return (
    <dialog
      aria-describedby="confirmation-description"
      aria-labelledby="confirmation-title"
      className="dashboard-confirmation"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      ref={dialogRef}
    >
      <div className="dashboard-confirmation-content">
        <h2 id="confirmation-title">{title}</h2>
        <p id="confirmation-description">{description}</p>
        <div className="dashboard-inline-actions">
          <button className="button button-outline button-small" disabled={busy} onClick={onCancel} type="button">
            {cancelLabel}
          </button>
          <button className="button button-primary button-small" disabled={busy} onClick={onConfirm} type="button">
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
