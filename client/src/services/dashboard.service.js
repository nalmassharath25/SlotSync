import { apiClient } from './api.js'

const getData = (response) => response.data.data

const dashboardService = {
  async listProviders(params = {}) {
    const response = await apiClient.get('/providers', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async getMyProviderProfile() {
    const response = await apiClient.get('/providers/me')
    return getData(response).provider
  },

  async createMyProviderProfile(details) {
    const response = await apiClient.post('/providers', details)
    return getData(response).provider
  },

  async listServices(params = {}) {
    const response = await apiClient.get('/services', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async listMyServices(params = {}) {
    const response = await apiClient.get('/services/me', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async createService(details) {
    const response = await apiClient.post('/services', details)
    return getData(response).service
  },

  async updateService(id, details) {
    const response = await apiClient.patch(`/services/${id}`, details)
    return getData(response).service
  },

  async deactivateService(id) {
    const response = await apiClient.delete(`/services/${id}`)
    return getData(response).service
  },

  async getAvailability() {
    const response = await apiClient.get('/availability/me')
    return getData(response).availability
  },

  async updateAvailability(details) {
    const response = await apiClient.patch('/availability/me', details)
    return getData(response).availability
  },

  async listAvailableSlots(params) {
    const response = await apiClient.get('/availability/slots', { params })
    return getData(response).slots
  },

  async bookAppointment(details) {
    const response = await apiClient.post('/appointments', details)
    return getData(response).appointment
  },

  async listCustomerAppointments(params = {}) {
    const response = await apiClient.get('/appointments/me', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async listProviderAppointments(params = {}) {
    const response = await apiClient.get('/appointments/provider', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async cancelAppointment(id, details = {}) {
    const response = await apiClient.patch(`/appointments/${id}/cancel`, details)
    return getData(response).appointment
  },

  async rescheduleAppointment(id, details) {
    const response = await apiClient.patch(`/appointments/${id}/reschedule`, details)
    return getData(response).appointment
  },

  async updateAppointmentStatus(id, status) {
    const response = await apiClient.patch(`/appointments/${id}/status`, { status })
    return getData(response).appointment
  },

  async getAdminDashboard() {
    const response = await apiClient.get('/admin/dashboard')
    return getData(response)
  },

  async listAdminUsers(params = {}) {
    const response = await apiClient.get('/admin/users', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async listAdminProviders(params = {}) {
    const response = await apiClient.get('/admin/providers', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },

  async setProviderActive(id, isActive) {
    const response = await apiClient.patch(`/admin/providers/${id}/status`, { isActive })
    return getData(response).provider
  },

  async listAdminAppointments(params = {}) {
    const response = await apiClient.get('/admin/appointments', { params })
    return { items: getData(response), pagination: response.data.pagination }
  },
}

export default dashboardService
