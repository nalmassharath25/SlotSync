import { LoaderCircle } from 'lucide-react'

export function LoadingState({ label = 'Loading dashboard…' }) {
  return (
    <div aria-live="polite" className="dashboard-state" role="status">
      <LoaderCircle aria-hidden="true" className="spinner" size={20} />
      <span>{label}</span>
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="dashboard-state dashboard-state-error" role="alert">
      <p>{message}</p>
      {onRetry && <button className="button button-outline button-small" onClick={onRetry} type="button">Try again</button>}
    </div>
  )
}

export function EmptyState({ title, children }) {
  return (
    <div className="dashboard-empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  )
}
