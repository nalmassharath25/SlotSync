import { useMemo, useState } from 'react'
import { CalendarPlus, Plus, Trash2 } from 'lucide-react'

const days = [
  { dayOfWeek: 1, name: 'Monday' },
  { dayOfWeek: 2, name: 'Tuesday' },
  { dayOfWeek: 3, name: 'Wednesday' },
  { dayOfWeek: 4, name: 'Thursday' },
  { dayOfWeek: 5, name: 'Friday' },
  { dayOfWeek: 6, name: 'Saturday' },
  { dayOfWeek: 0, name: 'Sunday' },
]
const defaultWindow = () => ({ startTime: '09:00', endTime: '17:00' })
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validateWindows(windows, label) {
  const sorted = [...windows].sort((a, b) => a.startTime.localeCompare(b.startTime))
  for (let index = 0; index < sorted.length; index += 1) {
    const window = sorted[index]
    if (!timePattern.test(window.startTime) || !timePattern.test(window.endTime) || window.startTime >= window.endTime) {
      return `${label}: each end time must be after its valid start time.`
    }
    if (index && sorted[index - 1].endTime > window.startTime) {
      return `${label}: working windows cannot overlap.`
    }
  }
  return ''
}

export default function ProviderAvailabilityEditor({ value, onChange, onSave, saving }) {
  const [newExceptionDate, setNewExceptionDate] = useState('')
  const [validationError, setValidationError] = useState('')
  const weeklySchedule = useMemo(() => value.weeklySchedule || [], [value.weeklySchedule])
  const exceptions = value.exceptions || []
  const today = new Date().toISOString().slice(0, 10)

  const dayEntries = useMemo(() => days.map((day) => ({
    ...day,
    schedule: weeklySchedule.find((item) => item.dayOfWeek === day.dayOfWeek),
  })), [weeklySchedule])

  const updateDay = (dayOfWeek, update) => {
    const current = weeklySchedule.find((item) => item.dayOfWeek === dayOfWeek)
    const next = current ? { ...current, ...update } : {
      dayOfWeek,
      windows: [defaultWindow()],
      ...update,
    }
    onChange({
      ...value,
      weeklySchedule: [
        ...weeklySchedule.filter((item) => item.dayOfWeek !== dayOfWeek),
        next,
      ].sort((a, b) => days.findIndex((day) => day.dayOfWeek === a.dayOfWeek) -
        days.findIndex((day) => day.dayOfWeek === b.dayOfWeek)),
    })
    setValidationError('')
  }

  const toggleDay = (dayOfWeek, enabled) => {
    if (enabled) {
      updateDay(dayOfWeek, { windows: [defaultWindow()] })
    } else {
      onChange({
        ...value,
        weeklySchedule: weeklySchedule.filter((item) => item.dayOfWeek !== dayOfWeek),
      })
      setValidationError('')
    }
  }

  const updateWindow = (dayOfWeek, index, field, fieldValue) => {
    const schedule = weeklySchedule.find((item) => item.dayOfWeek === dayOfWeek)
    updateDay(dayOfWeek, {
      windows: schedule.windows.map((window, windowIndex) =>
        windowIndex === index ? { ...window, [field]: fieldValue } : window,
      ),
    })
  }

  const addWindow = (dayOfWeek) => {
    const schedule = weeklySchedule.find((item) => item.dayOfWeek === dayOfWeek)
    const lastWindow = [...schedule.windows].sort((a, b) => a.endTime.localeCompare(b.endTime)).at(-1)
    const [hour, minute] = lastWindow.endTime.split(':').map(Number)
    const nextStartMinutes = hour * 60 + minute
    if (nextStartMinutes >= 23 * 60 + 59) {
      setValidationError('There is no room to add another working window after the current hours.')
      return
    }
    const endMinutes = Math.min(nextStartMinutes + 60, 23 * 60 + 59)
    const asTime = (minutes) =>
      `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    updateDay(dayOfWeek, {
      windows: [...schedule.windows, {
        startTime: asTime(nextStartMinutes),
        endTime: asTime(endMinutes),
      }],
    })
  }

  const removeWindow = (dayOfWeek, index) => {
    const schedule = weeklySchedule.find((item) => item.dayOfWeek === dayOfWeek)
    updateDay(dayOfWeek, {
      windows: schedule.windows.filter((_, windowIndex) => windowIndex !== index),
    })
  }

  const addException = () => {
    if (!newExceptionDate || exceptions.some((item) => item.date === newExceptionDate)) {
      setValidationError('Choose a date that is not already in your exceptions.')
      return
    }
    onChange({
      ...value,
      exceptions: [...exceptions, {
        date: newExceptionDate,
        isClosed: true,
        reason: '',
        windows: [],
      }].sort((a, b) => a.date.localeCompare(b.date)),
    })
    setNewExceptionDate('')
    setValidationError('')
  }

  const updateException = (date, update) => {
    onChange({
      ...value,
      exceptions: exceptions.map((item) => item.date === date ? { ...item, ...update } : item),
    })
    setValidationError('')
  }

  const save = (event) => {
    event.preventDefault()
    if (!value.timezone?.trim()) {
      setValidationError('Enter a timezone, such as Asia/Kolkata.')
      return
    }
    for (const schedule of weeklySchedule) {
      const error = validateWindows(schedule.windows, days.find((day) => day.dayOfWeek === schedule.dayOfWeek)?.name || 'Weekly schedule')
      if (error) {
        setValidationError(error)
        return
      }
    }
    for (const exception of exceptions) {
      if (!isCalendarDate(exception.date)) {
        setValidationError('Each exception must have a valid date.')
        return
      }
      if (exception.isClosed && exception.windows.length) {
        setValidationError(`${exception.date}: closed dates cannot include working windows.`)
        return
      }
      if (!exception.isClosed && !exception.windows.length) {
        setValidationError(`${exception.date}: add at least one window or mark the date closed.`)
        return
      }
      const error = validateWindows(exception.windows, exception.date)
      if (error) {
        setValidationError(error)
        return
      }
    }
    setValidationError('')
    onSave(event)
  }

  return (
    <form className="dashboard-form availability-editor" onSubmit={save}>
      <label className="availability-timezone">
        Timezone
        <input
          autoComplete="off"
          onChange={(event) => onChange({ ...value, timezone: event.target.value })}
          placeholder="Asia/Kolkata"
          required
          value={value.timezone || ''}
        />
      </label>

      <fieldset className="availability-week">
        <legend>Weekly hours</legend>
        <p className="dashboard-description">Choose working days and add one or more local-time windows for each day.</p>
        {dayEntries.map(({ dayOfWeek, name, schedule }) => (
          <div className="availability-day" key={dayOfWeek}>
            <label className="availability-day-toggle">
              <input
                checked={Boolean(schedule)}
                onChange={(event) => toggleDay(dayOfWeek, event.target.checked)}
                type="checkbox"
              />
              <span>{name}</span>
            </label>
            {schedule ? (
              <div className="availability-windows">
                {schedule.windows.map((window, index) => (
                  <div className="availability-window" key={`${dayOfWeek}-${index}`}>
                    <label>
                      <span className="availability-visually-hidden">{name} window {index + 1} start time</span>
                      <input
                        aria-label={`${name} window ${index + 1} start time`}
                        onChange={(event) => updateWindow(dayOfWeek, index, 'startTime', event.target.value)}
                        type="time"
                        value={window.startTime}
                      />
                    </label>
                    <span aria-hidden="true">to</span>
                    <label>
                      <span className="availability-visually-hidden">{name} window {index + 1} end time</span>
                      <input
                        aria-label={`${name} window ${index + 1} end time`}
                        onChange={(event) => updateWindow(dayOfWeek, index, 'endTime', event.target.value)}
                        type="time"
                        value={window.endTime}
                      />
                    </label>
                    <button
                      aria-label={`Remove ${name} window ${index + 1}`}
                      className="button button-quiet button-small availability-remove"
                      disabled={schedule.windows.length === 1}
                      onClick={() => removeWindow(dayOfWeek, index)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={16} />
                    </button>
                  </div>
                ))}
                <button className="button button-quiet button-small availability-add-window" onClick={() => addWindow(dayOfWeek)} type="button">
                  <Plus aria-hidden="true" size={15} /> Add hours
                </button>
              </div>
            ) : <span className="availability-day-off">Day off</span>}
          </div>
        ))}
      </fieldset>

      <fieldset className="availability-exceptions">
        <legend>Dates and holidays</legend>
        <p className="dashboard-description">Add closed dates or special hours. Existing saved exceptions are preserved until you edit or remove them.</p>
        <div className="availability-add-exception">
          <label>
            Add a date
            <input
              min={today}
              onChange={(event) => setNewExceptionDate(event.target.value)}
              type="date"
              value={newExceptionDate}
            />
          </label>
          <button className="button button-outline button-small" disabled={!newExceptionDate} onClick={addException} type="button">
            <CalendarPlus aria-hidden="true" size={16} /> Add date
          </button>
        </div>
        {exceptions.length === 0 ? <p className="availability-day-off">No date exceptions added.</p> : (
          <div className="availability-exception-list">
            {exceptions.map((exception) => (
              <div className="availability-exception" key={exception.date}>
                <div className="availability-exception-heading">
                  <strong>{exception.date}</strong>
                  <button
                    aria-label={`Remove exception for ${exception.date}`}
                    className="button button-quiet button-small availability-remove"
                    onClick={() => onChange({ ...value, exceptions: exceptions.filter((item) => item.date !== exception.date) })}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                  </button>
                </div>
                <label className="availability-day-toggle">
                  <input
                    checked={Boolean(exception.isClosed)}
                    onChange={(event) => updateException(exception.date, {
                      isClosed: event.target.checked,
                      windows: event.target.checked ? [] : (exception.windows.length ? exception.windows : [defaultWindow()]),
                    })}
                    type="checkbox"
                  />
                  <span>Closed all day</span>
                </label>
                <label>
                  Reason (optional)
                  <input
                    maxLength="250"
                    onChange={(event) => updateException(exception.date, { reason: event.target.value })}
                    value={exception.reason || ''}
                  />
                </label>
                {!exception.isClosed && (
                  <div className="availability-exception-hours">
                    {exception.windows.map((window, index) => (
                      <div className="availability-window" key={`${exception.date}-${index}`}>
                        <label>
                          <span className="availability-visually-hidden">{exception.date} window {index + 1} start time</span>
                          <input
                            aria-label={`${exception.date} window ${index + 1} start time`}
                            onChange={(event) => updateException(exception.date, {
                              windows: exception.windows.map((item, itemIndex) => itemIndex === index ? { ...item, startTime: event.target.value } : item),
                            })}
                            type="time"
                            value={window.startTime}
                          />
                        </label>
                        <span aria-hidden="true">to</span>
                        <label>
                          <span className="availability-visually-hidden">{exception.date} window {index + 1} end time</span>
                          <input
                            aria-label={`${exception.date} window ${index + 1} end time`}
                            onChange={(event) => updateException(exception.date, {
                              windows: exception.windows.map((item, itemIndex) => itemIndex === index ? { ...item, endTime: event.target.value } : item),
                            })}
                            type="time"
                            value={window.endTime}
                          />
                        </label>
                        <button
                          aria-label={`Remove ${exception.date} window ${index + 1}`}
                          className="button button-quiet button-small availability-remove"
                          disabled={exception.windows.length === 1}
                          onClick={() => updateException(exception.date, {
                            windows: exception.windows.filter((_, itemIndex) => itemIndex !== index),
                          })}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={16} />
                        </button>
                      </div>
                    ))}
                    <button
                      className="button button-quiet button-small availability-add-window"
                      onClick={() => updateException(exception.date, { windows: [...exception.windows, defaultWindow()] })}
                      type="button"
                    >
                      <Plus aria-hidden="true" size={15} /> Add special hours
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </fieldset>

      {validationError && <p className="availability-validation" role="alert">{validationError}</p>}
      <button className="button button-primary button-small" disabled={saving} type="submit">
        {saving ? 'Saving availability…' : 'Save availability'}
      </button>
    </form>
  )
}
