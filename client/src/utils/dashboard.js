export function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

export function formatDateTime(value, timezone = 'UTC') {
  if (!value) return 'Time unavailable'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'

  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(date)
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(date)
  }
}

export function formatTime(value, timezone = 'UTC') {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'
  try {
    return new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: timezone }).format(date)
  } catch {
    return new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: 'UTC' }).format(date)
  }
}

export function getId(value) {
  return value?.id || value?._id || ''
}

export function getAppointmentName(appointment) {
  return appointment.serviceSnapshot?.name || 'Appointment'
}

export function getAppointmentTimezone(appointment) {
  return appointment.timezone || 'UTC'
}

export function isActiveAppointment(appointment) {
  return ['pending', 'confirmed'].includes(appointment.status)
}

export function getPaginationLabel(pagination) {
  if (!pagination) return ''
  return `Page ${pagination.page} of ${Math.max(pagination.pages, 1)} · ${pagination.total} total`
}

const currencyDigits = (currency) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits

export function currencyAmountToMinorUnits(amount, currency) {
  const digits = currencyDigits(currency)
  const text = String(amount).trim()
  const match = text.match(/^(\d+)(?:\.(\d+))?$/)
  if (!match || (match[2]?.length || 0) > digits) {
    throw new Error(`Enter a valid ${currency} amount with no more than ${digits} decimal places.`)
  }
  const factor = 10 ** digits
  const fractional = (match[2] || '').padEnd(digits, '0')
  const minor = Number(match[1]) * factor + Number(fractional || 0)
  if (!Number.isSafeInteger(minor)) {
    throw new Error('The amount is too large.')
  }
  return minor
}

export function minorUnitsToCurrencyAmount(amount, currency) {
  const digits = currencyDigits(currency)
  return (Number(amount) / (10 ** digits)).toFixed(digits)
}

export function formatCurrency(amountMinor, currency) {
  const digits = currencyDigits(currency)
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(amountMinor) / (10 ** digits))
}
