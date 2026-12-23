import { apiClient } from './api.js'

const getPayload = (response) => response.data.data

const authService = {
  async login(credentials) {
    const response = await apiClient.post('/auth/login', credentials, { skipAuth: true })
    return getPayload(response)
  },

  async register(details) {
    const { name, email, password } = details
    const response = await apiClient.post(
      '/auth/register',
      { name, email, password },
      { skipAuth: true },
    )
    return getPayload(response)
  },

  async getCurrentUser() {
    const response = await apiClient.get('/auth/me')
    return getPayload(response).user
  },
}

export default authService
