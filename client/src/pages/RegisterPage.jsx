import { useState } from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import FormField from '../components/FormField.jsx'
import AuthPageLayout from '../layouts/AuthPageLayout.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { getDashboardPath } from '../utils/routes.js'

export default function RegisterPage() {
  const { isAuthenticated, register, user } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const navigate = useNavigate()

  if (isAuthenticated) {
    return <Navigate replace to={getDashboardPath(user.role)} />
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')

    if (new TextEncoder().encode(password).length > 72) {
      setErrorMessage('Password must not exceed 72 bytes.')
      return
    }

    setIsSubmitting(true)

    try {
      const authenticatedUser = await register({
        name: name.trim(),
        email: email.trim(),
        password,
      })
      navigate(getDashboardPath(authenticatedUser.role), { replace: true })
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'We could not create your account. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPageLayout
      description="Create an account to find and manage appointments."
      footerLinkLabel="Sign in"
      footerLinkTo="/login"
      footerPrompt="Already have an account?"
      title="Create your account"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <FormField
          autoComplete="name"
          id="register-name"
          label="Full name"
          maxLength={100}
          minLength={2}
          name="name"
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          value={name}
        />
        <FormField
          autoComplete="email"
          id="register-email"
          label="Email address"
          maxLength={254}
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          type="email"
          value={email}
        />
        <FormField
          autoComplete="new-password"
          id="register-password"
          label="Password"
          minLength={8}
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          type="password"
          value={password}
          helpText="Use at least 8 characters. Maximum 72 UTF-8 bytes."
        />
        <p className="registration-role-note">
          New accounts are created as customer accounts. Provider and admin access is managed separately.
        </p>
        <button className="button button-primary button-submit" disabled={isSubmitting} type="submit">
          {isSubmitting ? (
            <><LoaderCircle aria-hidden="true" className="spinner" size={18} /> Creating account…</>
          ) : (
            <>Create account <ArrowRight aria-hidden="true" size={18} /></>
          )}
        </button>
      </form>
      <Link className="auth-back-link" to="/">
        Back to home
      </Link>
    </AuthPageLayout>
  )
}
