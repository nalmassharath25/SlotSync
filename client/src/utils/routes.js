const roleDashboardPaths = {
  customer: '/dashboard/customer',
  provider: '/dashboard/provider',
  admin: '/dashboard/admin',
}

export function getDashboardPath(role) {
  return roleDashboardPaths[role] || '/'
}

export function getSafeReturnPath(location) {
  const pathname = location?.pathname

  if (
    typeof pathname !== 'string'
    || !pathname.startsWith('/')
    || pathname.startsWith('//')
    || ['/login', '/register', '/unauthorized'].includes(pathname)
  ) {
    return null
  }

  const destination = `${pathname}${location.search || ''}${location.hash || ''}`

  try {
    const resolved = new URL(destination, window.location.origin)
    if (resolved.origin !== window.location.origin) {
      return null
    }

    return `${resolved.pathname}${resolved.search}${resolved.hash}`
  } catch {
    return null
  }
}
