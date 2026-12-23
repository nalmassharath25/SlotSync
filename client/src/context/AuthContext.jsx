import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './auth-context.js'
import authService from '../services/auth.service.js'
import { clearSessionToken, getSessionToken, saveSessionToken } from '../utils/session.js'

export function AuthProvider({ children }) {
  const [authState, setAuthState] = useState(() => ({
    status: getSessionToken() ? 'loading' : 'unauthenticated',
    user: null,
  }))

  const restoreSession = useCallback(async () => {
    const token = getSessionToken()

    if (!token) {
      return
    }

    try {
      const user = await authService.getCurrentUser()
      setAuthState({ status: 'authenticated', user })
    } catch (error) {
      if (error.response?.status === 401) {
        clearSessionToken()
        setAuthState({ status: 'unauthenticated', user: null })
        return
      }

      setAuthState({ status: 'error', user: null })
    }
  }, [])

  const retrySession = useCallback(() => {
    if (!getSessionToken()) {
      setAuthState({ status: 'unauthenticated', user: null })
      return
    }

    setAuthState({ status: 'loading', user: null })
    void restoreSession()
  }, [restoreSession])

  useEffect(() => {
    if (!getSessionToken()) {
      return undefined
    }

    const timerId = window.setTimeout(() => {
      void restoreSession()
    }, 0)

    return () => window.clearTimeout(timerId)
  }, [restoreSession])

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSessionToken()
      setAuthState({ status: 'unauthenticated', user: null })
    }

    window.addEventListener('slotsync:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('slotsync:unauthorized', handleUnauthorized)
  }, [])

  const login = useCallback(async (credentials) => {
    const { user, token } = await authService.login(credentials)
    saveSessionToken(token)
    setAuthState({ status: 'authenticated', user })
    return user
  }, [])

  const register = useCallback(async (details) => {
    const { user, token } = await authService.register(details)
    saveSessionToken(token)
    setAuthState({ status: 'authenticated', user })
    return user
  }, [])

  const logout = useCallback(() => {
    clearSessionToken()
    setAuthState({ status: 'unauthenticated', user: null })
  }, [])

  const value = useMemo(() => ({
    ...authState,
    isLoading: authState.status === 'loading',
    isAuthenticated: authState.status === 'authenticated',
    login,
    register,
    logout,
    retrySession,
  }), [authState, login, register, logout, retrySession])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
