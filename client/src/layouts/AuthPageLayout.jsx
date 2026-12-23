import { Link } from 'react-router-dom'
import PublicLayout from './PublicLayout.jsx'

export default function AuthPageLayout({
  title,
  description,
  footerPrompt,
  footerLinkLabel,
  footerLinkTo,
  children,
}) {
  return (
    <PublicLayout>
      <section aria-labelledby="auth-title" className="auth-page site-container">
        <div className="auth-aside">
          <span className="eyebrow">A better way to make time</span>
          <h1>Appointments that fit your day.</h1>
          <p>Find a service, choose a time that works, and keep everything in one place.</p>
          <div className="auth-aside-note">
            <span className="auth-note-dot" aria-hidden="true" />
            A simpler schedule starts here.
          </div>
        </div>
        <div className="auth-card">
          <div className="auth-card-heading">
            <h2 id="auth-title">{title}</h2>
            <p>{description}</p>
          </div>
          {children}
          <p className="auth-switch">
            {footerPrompt}{' '}
            <Link to={footerLinkTo}>{footerLinkLabel}</Link>
          </p>
        </div>
      </section>
    </PublicLayout>
  )
}
