import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'

export default function ProtectedRoute({ allowedRoles, children }) {
  const { status, user, retrySession } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <p role="status">Restoring your session…</p>
  }

  if (status === 'error') {
    return (
      <main>
        <p role="alert">Your session could not be verified. Check your connection and try again.</p>
        <button type="button" onClick={retrySession}>Try again</button>
      </main>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return children
}
