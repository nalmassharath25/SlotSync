import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Clock3, Settings2, Wrench } from 'lucide-react'
import DashboardLayout from '../components/DashboardLayout.jsx'
import ConfirmationDialog from '../components/ConfirmationDialog.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/DashboardState.jsx'
import ProviderAvailabilityEditor from '../components/ProviderAvailabilityEditor.jsx'
import dashboardService from '../services/dashboard.service.js'
import {
  currencyAmountToMinorUnits,
  formatCurrency,
  formatDateTime,
  getAppointmentName,
  getAppointmentTimezone,
  getErrorMessage,
  getId,
  minorUnitsToCurrencyAmount,
} from '../utils/dashboard.js'

const navigation = [
  { label: 'Overview', to: '/dashboard/provider' },
  { label: 'Services', to: '/dashboard/provider#services', icon: Wrench },
  { label: 'Availability', to: '/dashboard/provider#availability', icon: Settings2 },
  { label: 'Appointments', to: '/dashboard/provider#appointments', icon: CalendarDays },
]
const emptyService = { name: '', description: '', durationMinutes: 30, priceAmount: '0.00', currency: 'INR' }
const initialAvailability = { timezone: 'Asia/Kolkata', weeklySchedule: [], exceptions: [] }
const emptyProfile = { businessName: '', category: '', description: '', timezone: 'Asia/Kolkata' }

const allowedNextStatuses = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['cancelled', 'completed', 'no_show'],
}

export default function ProviderDashboard() {
  const [profile, setProfile] = useState(null)
  const [profileForm, setProfileForm] = useState(emptyProfile)
  const [profileMissing, setProfileMissing] = useState(false)
  const [services, setServices] = useState([])
  const [availability, setAvailability] = useState(initialAvailability)
  const [appointments, setAppointments] = useState([])
  const [serviceForm, setServiceForm] = useState(emptyService)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmation, setConfirmation] = useState(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      let ownProfile
      try {
        ownProfile = await dashboardService.getMyProviderProfile()
      } catch (requestError) {
        if (
          requestError.response?.status !== 404 ||
          requestError.response?.data?.code !== 'PROVIDER_PROFILE_NOT_FOUND'
        ) {
          throw requestError
        }
        setProfile(null)
        setProfileMissing(true)
        setServices([])
        setAppointments([])
        return
      }

      setProfile(ownProfile)
      setProfileMissing(false)
      setProfileForm({
        businessName: ownProfile.businessName,
        category: ownProfile.category,
        description: ownProfile.description || '',
        timezone: ownProfile.timezone,
      })
      const [serviceResult, availabilityResult, appointmentResult] = await Promise.all([
        dashboardService.listMyServices({ limit: 50 }),
        dashboardService.getAvailability(),
        dashboardService.listProviderAppointments({ limit: 50 }),
      ])
      setServices(serviceResult.items)
      setAvailability(availabilityResult)
      setAppointments(appointmentResult.items)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load provider workspace. Complete your provider profile or try again.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timerId = window.setTimeout(() => { void loadDashboard() }, 0)
    return () => window.clearTimeout(timerId)
  }, [loadDashboard])

  const createProviderProfile = async (event) => {
    event.preventDefault()
    setBusy('profile')
    setError('')
    setNotice('')
    try {
      const created = await dashboardService.createMyProviderProfile(profileForm)
      setProfile(created)
      setProfileMissing(false)
      setNotice('Business profile created. You can now configure services and availability.')
      await loadDashboard()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not create your business profile.'))
    } finally {
      setBusy('')
    }
  }

  const saveService = async (event) => {
    event.preventDefault()
    setBusy('service')
    setError('')
    setNotice('')
    try {
      const { priceAmount, ...serviceDetails } = serviceForm
      const payload = {
        ...serviceDetails,
        durationMinutes: Number(serviceForm.durationMinutes),
        priceMinor: currencyAmountToMinorUnits(priceAmount, serviceForm.currency),
      }
      if (editingId) await dashboardService.updateService(editingId, payload)
      else await dashboardService.createService(payload)
      setServiceForm(emptyService)
      setEditingId('')
      setNotice(editingId ? 'Service updated.' : 'Service created.')
      await loadDashboard()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not save this service.'))
    } finally {
      setBusy('')
    }
  }

  const editService = (service) => {
    setEditingId(getId(service))
    setServiceForm({
      name: service.name,
      description: service.description || '',
      durationMinutes: service.durationMinutes,
      priceAmount: minorUnitsToCurrencyAmount(service.priceMinor, service.currency),
      currency: service.currency,
    })
  }

  const deactivateService = async (id) => {
    const service = services.find((item) => getId(item) === id)
    setConfirmation({
      kind: 'service',
      id,
      title: 'Deactivate this service?',
      description: `${service?.name || 'This service'} will no longer be offered for new bookings. Existing appointments are not changed.`,
      confirmLabel: 'Deactivate service',
    })
  }

  const saveAvailability = async (event) => {
    event.preventDefault()
    setBusy('availability')
    setError('')
    setNotice('')
    try {
      const updated = await dashboardService.updateAvailability({
        timezone: availability.timezone,
        weeklySchedule: availability.weeklySchedule,
        exceptions: availability.exceptions,
      })
      setAvailability(updated)
      setNotice('Availability saved.')
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not save availability.'))
    } finally {
      setBusy('')
    }
  }

  const changeAppointmentStatus = async (id, status) => {
    const appointment = appointments.find((item) => item.id === id)
    setConfirmation({
      kind: 'appointment',
      id,
      title: `${status === 'cancelled' ? 'Cancel' : 'Update'} this appointment?`,
      description: `${getAppointmentName(appointment || {})} will be marked ${status.replace('_', ' ')}.`,
      confirmLabel: status === 'cancelled' ? 'Cancel appointment' : `Mark ${status.replace('_', ' ')}`,
      status,
    })
  }

  const confirmProviderAction = async () => {
    if (!confirmation) return
    const { kind, id, status } = confirmation
    setBusy(id)
    setError('')
    setNotice('')
    try {
      if (kind === 'service') {
        await dashboardService.deactivateService(id)
        setNotice('Service deactivated. Existing appointments were not changed.')
      } else {
        await dashboardService.updateAppointmentStatus(id, status)
        setNotice(`Appointment marked ${status.replace('_', ' ')}.`)
      }
      setConfirmation(null)
      await loadDashboard()
    } catch (requestError) {
      setError(getErrorMessage(requestError, kind === 'service' ? 'Could not deactivate this service.' : 'Could not update appointment status.'))
    } finally {
      setBusy('')
    }
  }

  const upcoming = appointments.filter((appointment) =>
    new Date(appointment.startAt) >= new Date() &&
    ['pending', 'confirmed'].includes(appointment.status),
  )

  return (
    <DashboardLayout
      description="Manage your services and availability, and keep upcoming appointments on track."
      navigation={navigation}
      title="Provider workspace"
    >
      {error && <ErrorState message={error} onRetry={loadDashboard} />}
      {notice && <p className="dashboard-notice" role="status">{notice}</p>}
      {loading ? <LoadingState /> : (
        <>
          {profileMissing ? (
            <section aria-labelledby="provider-profile-title" className="dashboard-card dashboard-profile-setup">
              <div className="dashboard-card-heading">
                <h2 id="provider-profile-title">Set up your business profile</h2>
                <Wrench aria-hidden="true" size={18} />
              </div>
              <p className="dashboard-description dashboard-section-note">
                Add your provider details to start managing services and availability. Your account remains the owner of this profile.
              </p>
              <form className="dashboard-form" onSubmit={createProviderProfile}>
                <div className="dashboard-form-row">
                  <label>
                    Business name
                    <input
                      autoComplete="organization"
                      maxLength="150"
                      minLength="2"
                      onChange={(event) => setProfileForm({ ...profileForm, businessName: event.target.value })}
                      required
                      value={profileForm.businessName}
                    />
                  </label>
                  <label>
                    Category
                    <input
                      maxLength="100"
                      onChange={(event) => setProfileForm({ ...profileForm, category: event.target.value })}
                      required
                      value={profileForm.category}
                    />
                  </label>
                  <label>
                    Timezone
                    <input
                      autoComplete="off"
                      maxLength="100"
                      onChange={(event) => setProfileForm({ ...profileForm, timezone: event.target.value })}
                      required
                      value={profileForm.timezone}
                    />
                  </label>
                </div>
                <label>
                  Description
                  <textarea
                    maxLength="1000"
                    onChange={(event) => setProfileForm({ ...profileForm, description: event.target.value })}
                    value={profileForm.description}
                  />
                </label>
                <button className="button button-primary button-small" disabled={Boolean(busy)} type="submit">
                  {busy === 'profile' ? 'Creating profile…' : 'Create business profile'}
                </button>
              </form>
            </section>
          ) : profile ? (
            <section aria-label="Business profile" className="provider-profile-banner">
              <span aria-hidden="true" className="provider-profile-mark"><Wrench size={20} /></span>
              <div>
                <p className="dashboard-eyebrow">Business profile</p>
                <h2>{profile.businessName}</h2>
                <p>{profile.category} · {profile.timezone}</p>
                {profile.description && <small>{profile.description}</small>}
              </div>
            </section>
          ) : null}
          {!profileMissing && (
            <>
          <section aria-label="Provider overview" className="dashboard-grid">
            <article className="dashboard-card">
              <div className="dashboard-metric">{services.filter((service) => service.isActive).length}</div>
              <div className="dashboard-metric-label">Active services</div>
            </article>
            <article className="dashboard-card">
              <div className="dashboard-metric">{upcoming.length}</div>
              <div className="dashboard-metric-label">Upcoming appointments</div>
            </article>
          </section>

          <section aria-labelledby="services-title" className="dashboard-card dashboard-section" id="services">
            <div className="dashboard-card-heading"><h2 id="services-title">Manage services</h2><Wrench size={18} /></div>
            <form className="dashboard-form dashboard-service-form" onSubmit={saveService}>
              <div className="dashboard-form-row">
                <label>Service name<input maxLength="150" minLength="2" onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} required value={serviceForm.name} /></label>
                <label>Duration (minutes)<input max="480" min="5" onChange={(event) => setServiceForm({ ...serviceForm, durationMinutes: event.target.value })} required type="number" value={serviceForm.durationMinutes} /></label>
                <label>Price
                  <input
                    min="0"
                    onChange={(event) => setServiceForm({ ...serviceForm, priceAmount: event.target.value })}
                    required
                    step="0.01"
                    type="number"
                    value={serviceForm.priceAmount ?? ''}
                  />
                </label>
                <label>Currency
                  <select onChange={(event) => setServiceForm({ ...serviceForm, currency: event.target.value })} value={serviceForm.currency}>
                    {['INR', 'USD', 'EUR', 'GBP'].map((currency) => <option key={currency}>{currency}</option>)}
                  </select>
                </label>
              </div>
              <label>Description<textarea maxLength="1000" onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} value={serviceForm.description} /></label>
              <div className="dashboard-inline-actions">
                <button className="button button-primary button-small" disabled={Boolean(busy)} type="submit">{busy === 'service' ? 'Saving…' : editingId ? 'Save changes' : 'Add service'}</button>
                {editingId && <button className="button button-outline button-small" onClick={() => { setEditingId(''); setServiceForm(emptyService) }} type="button">Stop editing</button>}
              </div>
            </form>
            {services.length === 0 ? <EmptyState title="No services yet" /> : (
              <div className="dashboard-list dashboard-section">
                {services.map((service) => (
                  <article className="dashboard-list-item service-card" key={getId(service)}>
                    <div><strong>{service.name}</strong><small>{service.durationMinutes} min · {formatCurrency(service.priceMinor, service.currency)} · {service.isActive ? 'Active' : 'Inactive'}</small><small>{service.description || 'No description'}</small></div>
                    <div className="dashboard-inline-actions">
                      <button className="button button-outline button-small" disabled={Boolean(busy)} onClick={() => editService(service)} type="button">Edit</button>
                      {service.isActive && <button className="button button-quiet button-small" disabled={Boolean(busy)} onClick={() => deactivateService(getId(service))} type="button">{busy === getId(service) ? 'Saving…' : 'Deactivate'}</button>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="availability-title" className="dashboard-card dashboard-section" id="availability">
            <div className="dashboard-card-heading"><h2 id="availability-title">Manage availability</h2><Settings2 size={18} /></div>
            <p className="dashboard-description dashboard-section-note">
              Set recurring local business hours and add date-specific holidays or special opening hours.
            </p>
            <ProviderAvailabilityEditor
              onChange={setAvailability}
              onSave={saveAvailability}
              saving={busy === 'availability'}
              value={availability}
            />
            <small className="dashboard-hint">Times use the provider timezone: {availability.timezone}. Existing schedules and exceptions are loaded for editing.</small>
          </section>

          <section aria-labelledby="provider-appointments-title" className="dashboard-card dashboard-section" id="appointments">
            <div className="dashboard-card-heading"><h2 id="provider-appointments-title">Upcoming appointments</h2><CalendarDays size={18} /></div>
            {upcoming.length === 0 ? <EmptyState title="No upcoming appointments" /> : (
              <div className="dashboard-list">
                {upcoming.map((appointment) => (
                  <article className="dashboard-list-item appointment-item" key={appointment.id}>
                    <div className="appointment-details">
                      <strong>{getAppointmentName(appointment)}</strong>
                      <small>{formatDateTime(appointment.startAt, getAppointmentTimezone(appointment))}</small>
                      <small>Customer ID: {appointment.customerId}</small>
                    </div>
                    <div className="appointment-controls">
                      <span className="dashboard-status" data-status={appointment.status}>{appointment.status}</span>
                      <div className="dashboard-inline-actions">
                        {(allowedNextStatuses[appointment.status] || []).map((status) => (
                          <button
                            className="button button-outline button-small"
                            disabled={Boolean(busy)}
                            key={status}
                            onClick={() => changeAppointmentStatus(appointment.id, status)}
                            type="button"
                          >
                            {busy === appointment.id ? 'Saving…' : status.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <p className="dashboard-hint"><Clock3 aria-hidden="true" size={14} /> Appointment actions are limited to transitions supported by SlotSync.</p>
            </>
          )}
        </>
      )}
      <ConfirmationDialog
        busy={Boolean(busy && confirmation)}
        cancelLabel="Go back"
        confirmLabel={confirmation?.confirmLabel}
        description={confirmation?.description}
        onCancel={() => setConfirmation(null)}
        onConfirm={confirmProviderAction}
        open={Boolean(confirmation)}
        title={confirmation?.title}
      />
    </DashboardLayout>
  )
}
