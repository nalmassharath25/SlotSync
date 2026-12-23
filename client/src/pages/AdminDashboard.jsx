import { useCallback, useEffect, useState } from 'react'
import { BarChart3, CalendarDays, Users, UserRoundCog } from 'lucide-react'
import DashboardLayout from '../components/DashboardLayout.jsx'
import ConfirmationDialog from '../components/ConfirmationDialog.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/DashboardState.jsx'
import dashboardService from '../services/dashboard.service.js'
import {
  formatDateTime,
  getAppointmentName,
  getErrorMessage,
  getId,
  getPaginationLabel,
} from '../utils/dashboard.js'

const navigation = [
  { label: 'Overview', to: '/dashboard/admin' },
  { label: 'Users', to: '/dashboard/admin#users', icon: Users },
  { label: 'Providers', to: '/dashboard/admin#providers', icon: UserRoundCog },
  { label: 'Appointments', to: '/dashboard/admin#appointments', icon: CalendarDays },
]

const initialPages = { users: 1, providers: 1, appointments: 1 }
const initialSearch = { userSearch: '', providerSearch: '' }

export default function AdminDashboard() {
  const [statistics, setStatistics] = useState(null)
  const [users, setUsers] = useState([])
  const [providers, setProviders] = useState([])
  const [appointments, setAppointments] = useState([])
  const [pages, setPages] = useState(initialPages)
  const [pagination, setPagination] = useState({})
  const [filters, setFilters] = useState({ userSearch: '', userRole: '', providerSearch: '', providerStatus: '', appointmentStatus: '' })
  const [searchText, setSearchText] = useState(initialSearch)
  const [confirmation, setConfirmation] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [stats, userResult, providerResult, appointmentResult] = await Promise.all([
        dashboardService.getAdminDashboard(),
        dashboardService.listAdminUsers({
          page: pages.users,
          limit: 20,
          ...(filters.userSearch ? { search: filters.userSearch } : {}),
          ...(filters.userRole ? { role: filters.userRole } : {}),
        }),
        dashboardService.listAdminProviders({
          page: pages.providers,
          limit: 20,
          ...(filters.providerSearch ? { search: filters.providerSearch } : {}),
          ...(filters.providerStatus ? { isActive: filters.providerStatus } : {}),
        }),
        dashboardService.listAdminAppointments({
          page: pages.appointments,
          limit: 20,
          ...(filters.appointmentStatus ? { status: filters.appointmentStatus } : {}),
        }),
      ])
      setStatistics(stats)
      setUsers(userResult.items)
      setProviders(providerResult.items)
      setAppointments(appointmentResult.items)
      setPagination({
        users: userResult.pagination,
        providers: providerResult.pagination,
        appointments: appointmentResult.pagination,
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load the admin dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [filters, pages])

  useEffect(() => {
    const timerId = window.setTimeout(() => { void loadDashboard() }, 0)
    return () => window.clearTimeout(timerId)
  }, [loadDashboard])

  const updateProvider = async (provider) => {
    const id = getId(provider)
    setConfirmation({
      provider,
      title: `${provider.isActive ? 'Deactivate' : 'Activate'} this provider?`,
      description: provider.isActive
        ? `${provider.businessName} will stop appearing as an active provider and cannot accept new bookings.`
        : `${provider.businessName} will become available to customers and can accept new bookings.`,
      confirmLabel: provider.isActive ? 'Deactivate provider' : 'Activate provider',
      id,
    })
  }

  const confirmProviderUpdate = async () => {
    if (!confirmation) return
    const { id, provider } = confirmation
    setBusy(id)
    setError('')
    setNotice('')
    try {
      await dashboardService.setProviderActive(id, !provider.isActive)
      setNotice(`Provider ${provider.isActive ? 'deactivated' : 'activated'}.`)
      setConfirmation(null)
      await loadDashboard()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not update provider status.'))
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setFilters((current) => {
        if (current.userSearch === searchText.userSearch && current.providerSearch === searchText.providerSearch) {
          return current
        }
        return { ...current, ...searchText }
      })
    }, 300)
    return () => window.clearTimeout(timerId)
  }, [searchText])

  const changePage = (section, delta) => {
    const pageInfo = pagination[section]
    if (!pageInfo) return
    setPages((current) => ({
      ...current,
      [section]: Math.max(1, Math.min(pageInfo.pages || 1, current[section] + delta)),
    }))
  }

  const pageControls = (section) => (
    <div className="dashboard-page-controls">
      <span>{getPaginationLabel(pagination[section])}</span>
      <button className="button button-outline button-small" disabled={!pagination[section] || pages[section] <= 1} onClick={() => changePage(section, -1)} type="button">Previous</button>
      <button className="button button-outline button-small" disabled={!pagination[section] || pages[section] >= pagination[section].pages} onClick={() => changePage(section, 1)} type="button">Next</button>
    </div>
  )

  return (
    <DashboardLayout
      description="Monitor the booking platform, review accounts and manage provider access."
      navigation={navigation}
      title="Administration"
    >
      {error && <ErrorState message={error} onRetry={loadDashboard} />}
      {notice && <p className="dashboard-notice" role="status">{notice}</p>}
      {loading ? <LoadingState /> : !statistics ? <EmptyState title="Dashboard statistics are unavailable" /> : (
        <>
          <section aria-label="Platform statistics" className="dashboard-grid admin-metrics">
            <Metric icon={Users} label="Customers" value={statistics.totalCustomers} />
            <Metric icon={UserRoundCog} label="Providers" value={statistics.totalProviders} />
            <Metric icon={UserRoundCog} label="Active providers" value={statistics.activeProviders} />
            <Metric icon={UserRoundCog} label="Inactive providers" value={statistics.inactiveProviders} />
            <Metric icon={BarChart3} label="Services" value={statistics.totalServices} />
            <Metric icon={CalendarDays} label="Appointments" value={statistics.totalAppointments} />
          </section>
          <section aria-label="Appointments by status" className="dashboard-grid dashboard-section">
            {Object.entries(statistics.appointmentsByStatus || {}).map(([status, count]) => (
              <article className="dashboard-card dashboard-status-metric" key={status}>
                <span className="dashboard-metric">{count}</span>
                <span className="dashboard-metric-label">{status.replace('_', ' ')}</span>
              </article>
            ))}
          </section>

          <section aria-labelledby="users-title" className="dashboard-card dashboard-section" id="users">
            <div className="dashboard-card-heading"><h2 id="users-title">User management</h2><Users size={18} /></div>
            <p className="dashboard-hint">User listing is read-only because the backend does not expose user mutation operations.</p>
            <div className="dashboard-toolbar">
              <input aria-label="Search users by name or email" onChange={(event) => { setSearchText({ ...searchText, userSearch: event.target.value }); setPages({ ...pages, users: 1 }) }} placeholder="Search name or email" type="search" value={searchText.userSearch} />
              <select aria-label="Filter users by role" onChange={(event) => { setFilters({ ...filters, userRole: event.target.value }); setPages({ ...pages, users: 1 }) }} value={filters.userRole}>
                <option value="">All roles</option>
                {['customer', 'provider', 'admin'].map((role) => <option key={role}>{role}</option>)}
              </select>
            </div>
            {users.length === 0 ? <EmptyState title="No users match these filters" /> : (
              <div className="dashboard-table-wrap"><table className="dashboard-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th></tr></thead>
                <tbody>{users.map((user) => (
                  <tr key={getId(user)}><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td>{user.isActive ? 'Active' : 'Inactive'}</td><td>{formatDateTime(user.createdAt)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
            {pageControls('users')}
          </section>

          <section aria-labelledby="providers-title" className="dashboard-card dashboard-section" id="providers">
            <div className="dashboard-card-heading"><h2 id="providers-title">Provider management</h2><UserRoundCog size={18} /></div>
            <div className="dashboard-toolbar">
              <input aria-label="Search providers by business or category" onChange={(event) => { setSearchText({ ...searchText, providerSearch: event.target.value }); setPages({ ...pages, providers: 1 }) }} placeholder="Search business or category" type="search" value={searchText.providerSearch} />
              <select aria-label="Filter providers by status" onChange={(event) => { setFilters({ ...filters, providerStatus: event.target.value }); setPages({ ...pages, providers: 1 }) }} value={filters.providerStatus}>
                <option value="">All provider statuses</option><option value="true">Active</option><option value="false">Inactive</option>
              </select>
            </div>
            {providers.length === 0 ? <EmptyState title="No providers match these filters" /> : (
              <div className="dashboard-table-wrap"><table className="dashboard-table">
                <thead><tr><th>Business</th><th>Category</th><th>Timezone</th><th>Status</th><th>Access</th></tr></thead>
                <tbody>{providers.map((provider) => (
                  <tr key={getId(provider)}>
                    <td>{provider.businessName}</td><td>{provider.category}</td><td>{provider.timezone}</td>
                    <td><span className="dashboard-status" data-status={provider.isActive ? 'active' : 'inactive'}>{provider.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td><button aria-label={`${provider.isActive ? 'Deactivate' : 'Activate'} ${provider.businessName}`} className="button button-outline button-small" disabled={Boolean(busy)} onClick={() => updateProvider(provider)} type="button">{busy === getId(provider) ? 'Saving…' : provider.isActive ? 'Deactivate' : 'Activate'}</button></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            {pageControls('providers')}
          </section>

          <section aria-labelledby="admin-appointments-title" className="dashboard-card dashboard-section" id="appointments">
            <div className="dashboard-card-heading"><h2 id="admin-appointments-title">Appointment monitoring</h2><CalendarDays size={18} /></div>
            <div className="dashboard-toolbar">
              <select aria-label="Filter appointments by status" onChange={(event) => { setFilters({ ...filters, appointmentStatus: event.target.value }); setPages({ ...pages, appointments: 1 }) }} value={filters.appointmentStatus}>
                <option value="">All appointment statuses</option>
                {['pending', 'confirmed', 'cancelled', 'completed', 'no_show'].map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}
              </select>
            </div>
            {appointments.length === 0 ? <EmptyState title="No appointments match this filter" /> : (
              <div className="dashboard-table-wrap"><table className="dashboard-table">
                <thead><tr><th>Service</th><th>Provider ID</th><th>Customer ID</th><th>When (UTC)</th><th>Status</th></tr></thead>
                <tbody>{appointments.map((appointment) => (
                  <tr key={appointment.id}><td>{getAppointmentName(appointment)}</td><td>{appointment.providerId}</td><td>{appointment.customerId}</td><td>{formatDateTime(appointment.startAt, 'UTC')}</td><td><span className="dashboard-status" data-status={appointment.status}>{appointment.status}</span></td></tr>
                ))}</tbody>
              </table></div>
            )}
            {pageControls('appointments')}
          </section>
        </>
      )}
      <ConfirmationDialog
        busy={Boolean(busy && confirmation)}
        cancelLabel="Go back"
        confirmLabel={confirmation?.confirmLabel}
        description={confirmation?.description}
        onCancel={() => setConfirmation(null)}
        onConfirm={confirmProviderUpdate}
        open={Boolean(confirmation)}
        title={confirmation?.title}
      />
    </DashboardLayout>
  )
}

function Metric({ icon: Icon, label, value }) {
  return (
    <article className="dashboard-card admin-metric">
      <span className="dashboard-metric-icon"><Icon aria-hidden="true" size={19} /></span>
      <div className="dashboard-metric">{value}</div>
      <div className="dashboard-metric-label">{label}</div>
    </article>
  )
}
