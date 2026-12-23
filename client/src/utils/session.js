const SESSION_TOKEN_KEY = 'slotsync.auth.token'

export function getSessionToken() {
  return window.sessionStorage.getItem(SESSION_TOKEN_KEY)
}

export function saveSessionToken(token) {
  window.sessionStorage.setItem(SESSION_TOKEN_KEY, token)
}

export function clearSessionToken() {
  window.sessionStorage.removeItem(SESSION_TOKEN_KEY)
}
