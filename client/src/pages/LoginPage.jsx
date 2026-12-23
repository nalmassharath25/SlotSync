import { useState } from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import FormField from '../components/FormField.jsx'
import AuthPageLayout from '../layouts/AuthPageLayout.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { getDashboardPath, getSafeReturnPath } from '../utils/routes.js'

export default function LoginPage() {
  const { isAuthenticated, login, user } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const location = useLocation()
  const navigate = useNavigate()

  if (isAuthenticated) {
    return <Navigate replace to={getDashboardPath(user.role)} />
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const authenticatedUser = await login({ email: email.trim(), password })
      const destination = getSafeReturnPath(location.state?.from)
        || getDashboardPath(authenticatedUser.role)
      navigate(destination, { replace: true })
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'We could not sign you in. Check your details and try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPageLayout
      description="Welcome back. Sign in to continue."
      footerLinkLabel="Create an account"
      footerLinkTo="/register"
      footerPrompt="New to SlotSync?"
      title="Welcome back"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <FormField
          autoComplete="email"
          id="login-email"
          label="Email address"
          maxLength={254}
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          type="email"
          value={email}
        />
        <FormField
          autoComplete="current-password"
          id="login-password"
          label="Password"
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          type="password"
          value={password}
        />
        <button className="button button-primary button-submit" disabled={isSubmitting} type="submit">
          {isSubmitting ? (
            <><LoaderCircle aria-hidden="true" className="spinner" size={18} /> Signing in…</>
          ) : (
            <>Sign in <ArrowRight aria-hidden="true" size={18} /></>
          )}
        </button>
      </form>
      <Link className="auth-back-link" to="/">
        Back to home
      </Link>
    </AuthPageLayout>
  )
}
