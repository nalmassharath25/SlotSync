import { CalendarCheck2, LayoutDashboard, LogOut } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'
import './dashboard.css'

export default function DashboardLayout({ title, description, navigation, children }) {
  const { user, logout } = useAuth()
  const location = useLocation()

  return (
    <div className="dashboard-shell">
      <header className="dashboard-header">
        <NavLink aria-label="SlotSync home" className="brand dashboard-brand" to="/">
          <span aria-hidden="true" className="brand-icon"><CalendarCheck2 size={20} /></span>
          <span>Slot<span className="brand-accent">Sync</span></span>
        </NavLink>
        <div className="dashboard-account">
          <span className="dashboard-user">{user?.name || 'Account'}</span>
          <button className="button button-outline button-small" onClick={logout} type="button">
            <LogOut aria-hidden="true" size={16} /> Sign out
          </button>
        </div>
      </header>

      <div className="dashboard-frame">
        <aside aria-label="Dashboard navigation" className="dashboard-sidebar">
          <NavLink className="dashboard-home-link" end to={navigation[0].to}>
            <LayoutDashboard aria-hidden="true" size={18} />
            <span>Overview</span>
          </NavLink>
          {navigation.slice(1).map(({ label, to, icon: Icon }) => (
            <Link
              aria-current={location.hash === to.slice(to.indexOf('#')) ? 'location' : undefined}
              className={`dashboard-nav-link${location.hash === to.slice(to.indexOf('#')) ? ' active' : ''}`}
              key={to}
              to={to}
            >
              <Icon aria-hidden="true" size={18} />
              <span>{label}</span>
            </Link>
          ))}
          <div className="dashboard-role-badge">{user?.role || 'user'} workspace</div>
        </aside>

        <main className="dashboard-main" id="dashboard-main" tabIndex="-1">
          <div className="dashboard-heading">
            <div>
              <p className="dashboard-eyebrow">SlotSync workspace</p>
              <h1>{title}</h1>
              <p className="dashboard-description">{description}</p>
            </div>
          </div>
          {children}
        </main>
      </div>
    </div>
  )
}
