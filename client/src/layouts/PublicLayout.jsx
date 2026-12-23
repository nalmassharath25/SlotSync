import { useState } from 'react'
import { ArrowUpRight, CalendarCheck2, Menu, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'
import { getDashboardPath } from '../utils/routes.js'

export default function PublicLayout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { isAuthenticated, user, logout } = useAuth()

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="site-container header-inner">
          <Link className="brand" to="/" aria-label="SlotSync home" onClick={closeMenu}>
            <span className="brand-icon" aria-hidden="true"><CalendarCheck2 size={21} /></span>
            <span>Slot<span className="brand-accent">Sync</span></span>
          </Link>

          <button
            aria-controls="primary-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="mobile-menu-toggle"
            onClick={() => setMenuOpen((isOpen) => !isOpen)}
            type="button"
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>

          <nav
            aria-label="Main navigation"
            className={`site-nav${menuOpen ? ' is-open' : ''}`}
            id="primary-navigation"
          >
            <div className="nav-links">
              <a href="/#features" onClick={closeMenu}>Features</a>
              <a href="/#how-it-works" onClick={closeMenu}>How it works</a>
            </div>
            <div className="nav-actions">
              {isAuthenticated ? (
                <>
                  <Link
                    className="button button-quiet"
                    onClick={closeMenu}
                    to={getDashboardPath(user.role)}
                  >
                    Dashboard <ArrowUpRight aria-hidden="true" size={16} />
                  </Link>
                  <button
                    className="button button-outline"
                    onClick={() => {
                      logout()
                      closeMenu()
                    }}
                    type="button"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link className="button button-quiet" onClick={closeMenu} to="/login">
                    Log in
                  </Link>
                  <Link className="button button-primary button-small" onClick={closeMenu} to="/register">
                    Get started <ArrowUpRight aria-hidden="true" size={16} />
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>

      <main id="main-content">{children}</main>

      <footer className="site-footer">
        <div className="site-container footer-inner">
          <Link className="brand footer-brand" to="/">
            <span className="brand-icon" aria-hidden="true"><CalendarCheck2 size={19} /></span>
            <span>Slot<span className="brand-accent">Sync</span></span>
          </Link>
          <p>Make room for what matters.</p>
          <span className="footer-copyright">© {new Date().getFullYear()} SlotSync</span>
        </div>
      </footer>
    </div>
  )
}
