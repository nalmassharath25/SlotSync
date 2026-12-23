import axios from 'axios'
import { clearSessionToken, getSessionToken } from '../utils/session.js'

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim()

export const apiClient = axios.create({
  baseURL: (configuredApiUrl || 'http://localhost:5000/api').replace(/\/+$/, ''),
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  if (!config.skipAuth) {
    const token = getSessionToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  delete config.skipAuth
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const headers = error.config?.headers
    const authorization = headers?.get?.('Authorization') ?? headers?.Authorization

    if (error.response?.status === 401 && authorization) {
      clearSessionToken()
      window.dispatchEvent(new Event('slotsync:unauthorized'))
    }

    return Promise.reject(error)
  },
)
