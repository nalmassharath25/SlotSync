import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Clock3, Search, UserRound } from 'lucide-react'
import DashboardLayout from '../components/DashboardLayout.jsx'
import ConfirmationDialog from '../components/ConfirmationDialog.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/DashboardState.jsx'
import dashboardService from '../services/dashboard.service.js'
import {
  formatDateTime,
  formatCurrency,
  formatTime,
  getAppointmentName,
  getAppointmentTimezone,
  getErrorMessage,
  getId,
  getPaginationLabel,
  isActiveAppointment,
} from '../utils/dashboard.js'

const navigation = [
  { label: 'Overview', to: '/dashboard/customer' },
  { label: 'Browse services', to: '/dashboard/customer#browse', icon: Search },
  { label: 'My appointments', to: '/dashboard/customer#appointments', icon: CalendarDays },
]

const today = () => new Date().toISOString().slice(0, 10)

export default function CustomerDashboard() {
  const [providers, setProviders] = useState([])
  const [services, setServices] = useState([])
  const [appointments, setAppointments] = useState([])
  const [pagination, setPagination] = useState(null)
  const [providerId, setProviderId] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [date, setDate] = useState(today)
  const [slots, setSlots] = useState([])
  const [selectedSlot, setSelectedSlot] = useState('')
  const [slotState, setSlotState] = useState('idle')
  const [slotError, setSlotError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [providerResult, serviceResult, appointmentResult] = await Promise.all([
        dashboardService.listProviders({ limit: 50 }),
        dashboardService.listServices({ limit: 50 }),
        dashboardService.listCustomerAppointments({ limit: 50 }),
      ])
      setProviders(providerResult.items)
      setServices(serviceResult.items)
      setAppointments(appointmentResult.items)
      setPagination(appointmentResult.pagination)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load your dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timerId = window.setTimeout(() => { void loadDashboard() }, 0)
    return () => window.clearTimeout(timerId)
  }, [loadDashboard])

  const providerServices = useMemo(
    () => services.filter((service) => service.providerId === providerId),
    [providerId, services],
  )

  const loadSlots = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setSlotError('')
    setSlots([])
    setSelectedSlot('')
    if (!providerId || !serviceId || !date) {
      setSlotError('Choose a provider, service, and date to see available times.')
      setSlotState('idle')
      return
    }
    setSlotState('loading')
    setBusy('slots')
    try {
      setSlots(await dashboardService.listAvailableSlots({ providerId, serviceId, date }))
      setSlotState('loaded')
    } catch (requestError) {
      setSlotError(getErrorMessage(requestError, 'Could not load available times.'))
      setSlotState('error')
    } finally {
      setBusy('')
    }
  }

  const bookSlot = async () => {
    if (!selectedSlot) return
    setBusy('book')
    setError('')
    setNotice('')
    try {
      await dashboardService.bookAppointment({ providerId, serviceId, startAt: selectedSlot })
      setNotice('Your appointment was booked.')
      setSelectedSlot('')
      setSlots([])
      setSlotState('idle')
      await loadDashboard()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Booking failed. The slot may no longer be available.'))
    } finally {
      setBusy('')
    }
  }

  const confirmAppointmentAction = async () => {
    if (!confirmation) return
    const { kind, appointment } = confirmation
    const id = appointment.id
    setBusy(id)
    setError('')
    setNotice('')
    try {
      if (kind === 'cancel') {
        await dashboardService.cancelAppointment(id)
        setNotice('Appointment cancelled. Its time is now available to other customers.')
      } else {
        await dashboardService.rescheduleAppointment(id, { startAt: selectedSlot })
        setNotice('Appointment rescheduled. Your previous time has been released.')
      }
      setConfirmation(null)
      setSelectedSlot('')
      setSlots([])
      setSlotState('idle')
      await loadDashboard()
    } catch (requestError) {
      setError(getErrorMessage(
        requestError,
        kind === 'cancel' ? 'Could not cancel this appointment.' : 'Could not reschedule this appointment.',
      ))
    } finally {
      setBusy('')
    }
  }

  const requestCancellation = (appointment) => {
    setConfirmation({
      kind: 'cancel',
      appointment,
      title: 'Cancel this appointment?',
      description: `${getAppointmentName(appointment)} on ${formatDateTime(appointment.startAt, getAppointmentTimezone(appointment))} will be cancelled and its time released.`,
      confirmLabel: 'Cancel appointment',
      cancelLabel: 'Keep appointment',
    })
  }

  const requestReschedule = (appointment) => {
    if (providerId !== appointment.providerId || serviceId !== appointment.serviceId) {
      setProviderId(appointment.providerId)
      setServiceId(appointment.serviceId)
      setSlots([])
      setSelectedSlot('')
      setSlotState('idle')
      setNotice('Choose a new available time for this appointment’s provider and service.')
      return
    }
    if (!selectedSlot) {
      setSlotError('Select an available time for this appointment before rescheduling.')
      return
    }
    setConfirmation({
      kind: 'reschedule',
      appointment,
      title: 'Reschedule appointment?',
      description: `Move ${getAppointmentName(appointment)} to ${formatDateTime(selectedSlot, getAppointmentTimezone(appointment))}? The original time will be released.`,
      confirmLabel: 'Confirm reschedule',
      cancelLabel: 'Go back',
    })
  }

  const activeAppointments = appointments.filter(isActiveAppointment)
  const nextAppointment = activeAppointments
    .filter((appointment) => new Date(appointment.startAt) > new Date())
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt))[0]

  return (
    <DashboardLayout
      description="Browse local services, book available times, and keep track of your plans."
      navigation={navigation}
      title="Your appointments"
    >
      {error && <ErrorState message={error} onRetry={loadDashboard} />}
      {notice && <p className="dashboard-notice" role="status">{notice}</p>}
      {loading ? <LoadingState /> : (
        <>
          <section aria-label="Customer overview" className="dashboard-grid">
            <article className="dashboard-card">
              <div className="dashboard-metric">{activeAppointments.length}</div>
              <div className="dashboard-metric-label">Upcoming and active appointments</div>
            </article>
            <article className="dashboard-card">
              <div className="dashboard-card-heading"><h2>Next appointment</h2><Clock3 size={18} /></div>
              {nextAppointment ? (
                <div className="dashboard-list-item">
                  <div><strong>{getAppointmentName(nextAppointment)}</strong><small>{formatDateTime(nextAppointment.startAt, getAppointmentTimezone(nextAppointment))}</small></div>
                  <span className="dashboard-status" data-status={nextAppointment.status}>{nextAppointment.status}</span>
                </div>
              ) : <EmptyState title="Nothing scheduled yet" />}
            </article>
          </section>

          <section aria-labelledby="browse-title" className="dashboard-card dashboard-section" id="browse">
            <div className="dashboard-card-heading">
              <h2 id="browse-title">Find a service and time</h2>
              <UserRound aria-hidden="true" size={18} />
            </div>
            {providers.length === 0 ? <EmptyState title="No providers are available right now" /> : (
              <>
                <form className="dashboard-form" onSubmit={loadSlots}>
                  <div className="dashboard-form-row">
                    <label>
                      Provider
                      <select onChange={(event) => {
                        setProviderId(event.target.value)
                        setServiceId('')
                        setSlots([])
                        setSelectedSlot('')
                        setSlotState('idle')
                        setSlotError('')
                      }} value={providerId}>
                        <option value="">Choose a provider</option>
                        {providers.map((provider) => (
                          <option key={getId(provider)} value={getId(provider)}>
                            {provider.businessName}{provider.category ? ` · ${provider.category}` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Service
                      <select disabled={!providerId} onChange={(event) => {
                        setServiceId(event.target.value)
                        setSlots([])
                        setSelectedSlot('')
                        setSlotState('idle')
                        setSlotError('')
                      }} value={serviceId}>
                        <option value="">Choose a service</option>
                        {providerServices.map((service) => (
                          <option key={getId(service)} value={getId(service)}>
                            {service.name} · {service.durationMinutes} min · {formatCurrency(service.priceMinor, service.currency)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Date
                      <input min={today()} onChange={(event) => {
                        setDate(event.target.value)
                        setSlots([])
                        setSelectedSlot('')
                        setSlotState('idle')
                        setSlotError('')
                      }} type="date" value={date} />
                    </label>
                  </div>
                  <button className="button button-primary button-small" disabled={busy === 'slots'} type="submit">
                    {busy === 'slots' ? 'Loading times…' : 'Show available times'}
                  </button>
                </form>
                {providerId && providerServices.length === 0 && (
                  <EmptyState title="No active services for this provider" />
                )}
                {slotState === 'idle' && providerId && serviceId && (
                  <p className="slot-feedback">Choose a date and select “Show available times” to check the schedule.</p>
                )}
                {slotState === 'loading' && <LoadingState label="Checking available appointment times…" />}
                {slotState === 'error' && <ErrorState message={slotError} />}
                {slotState === 'loaded' && slots.length === 0 && (
                  <EmptyState title="No available times for this date">
                    Try another date or check back later.
                  </EmptyState>
                )}
                {slotState === 'loaded' && slots.length > 0 && (
                  <div className="slot-results">
                    <p className="slot-results-heading">{slots.length} available {slots.length === 1 ? 'time' : 'times'} · {date}</p>
                    <div className="slot-picker" aria-label="Available appointment slots">
                    {slots.map((slot) => (
                      <button
                        aria-pressed={selectedSlot === slot.startAt}
                        className={`slot-option${selectedSlot === slot.startAt ? ' is-selected' : ''}`}
                        key={slot.startAt}
                        onClick={() => setSelectedSlot(slot.startAt)}
                        type="button"
                      >
                        <Clock3 aria-hidden="true" size={15} />{formatTime(slot.startAt, slot.timezone)}
                        {selectedSlot === slot.startAt && <span className="slot-selected-label">Selected</span>}
                      </button>
                    ))}
                    </div>
                    <button className="button button-primary button-small" disabled={!selectedSlot || Boolean(busy)} onClick={bookSlot} type="button">
                      {busy === 'book' ? 'Booking…' : 'Book selected time'}
                    </button>
                  </div>
                )}
                {slotError && slotState !== 'error' && <p className="slot-inline-error" role="alert">{slotError}</p>}
              </>
            )}
          </section>

          <section aria-labelledby="appointments-title" className="dashboard-card dashboard-section" id="appointments">
            <div className="dashboard-card-heading">
              <h2 id="appointments-title">Appointment history</h2>
              <span className="dashboard-pagination">{getPaginationLabel(pagination)}</span>
            </div>
            {appointments.length === 0 ? <EmptyState title="Your appointment history is empty" /> : (
              <div className="dashboard-list">
                {appointments.map((appointment) => {
                  const provider = providers.find((item) => getId(item) === appointment.providerId)
                  const canManage = isActiveAppointment(appointment)
                  return (
                    <article className="dashboard-list-item appointment-item" key={appointment.id}>
                      <div className="appointment-details">
                        <strong>{getAppointmentName(appointment)}</strong>
                        <small>{provider?.businessName || 'Provider'} · {formatDateTime(appointment.startAt, getAppointmentTimezone(appointment))}</small>
                        <small>{appointment.serviceSnapshot?.durationMinutes} min · {formatCurrency(appointment.serviceSnapshot?.priceMinor || 0, appointment.serviceSnapshot?.currency || 'INR')}</small>
                      </div>
                      <div className="appointment-controls">
                        <span className="dashboard-status" data-status={appointment.status}>{appointment.status}</span>
                        {canManage && (
                          <div className="dashboard-inline-actions">
                            <button className="button button-outline button-small" disabled={Boolean(busy)} onClick={() => requestCancellation(appointment)} type="button">
                              {busy === appointment.id ? 'Saving…' : 'Cancel'}
                            </button>
                            <button className="button button-quiet button-small" disabled={Boolean(busy)} onClick={() => requestReschedule(appointment)} type="button">
                              Reschedule
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </>
      )}
      <ConfirmationDialog
        busy={Boolean(busy && confirmation)}
        cancelLabel={confirmation?.cancelLabel}
        confirmLabel={confirmation?.confirmLabel}
        description={confirmation?.description}
        onCancel={() => setConfirmation(null)}
        onConfirm={confirmAppointmentAction}
        open={Boolean(confirmation)}
        title={confirmation?.title}
      />
    </DashboardLayout>
  )
}
