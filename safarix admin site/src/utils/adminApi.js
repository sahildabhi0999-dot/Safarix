import apiClient from './apiClient.js'

const normalizeStatus = (value) => {
  const text = String(value || '').replaceAll('_', ' ').toLowerCase()
  return text ? text[0].toUpperCase() + text.slice(1) : ''
}

export const normalizeAdminRecord = (entity, record) => {
  if (!record || typeof record !== 'object') return record
  const id = record.id || record._id
  if (entity === 'users') return { ...record, id, name: record.profile?.fullName || record.email, phone: record.mobile, date: record.createdAt, bookings: record.profile?.bookingCount ?? 0, spent: record.profile?.totalSpent ?? 0 }
  if (entity === 'drivers') return { ...record, id, employeeId: record.employeeId || record.id, role: 'Driver', name: record.fullName, bus: record.assignedBusId?.busNumber || '', license: record.licenseNumber, expiry: record.licenseExpiry ? String(record.licenseExpiry).slice(0, 10) : '', experience: record.experienceYears, status: normalizeStatus(record.status) }
  if (entity === 'conductors') return { ...record, id, employeeId: record.employeeId || record.id, role: 'Conductor', name: record.fullName, bus: record.assignedBusId?.busNumber || '', status: normalizeStatus(record.status) }
  if (entity === 'maintenance') return { ...record, id, bus: record.busId?.busNumber || '', type: normalizeStatus(record.workType), date: record.startDate ? String(record.startDate).slice(0, 10) : '', completion: record.completionDate ? String(record.completionDate).slice(0, 10) : '', detail: record.description, status: normalizeStatus(record.status) }
  if (entity === 'bookings') return { ...record, id, number: record.pnr, passenger: record.passengerName || record.userId?.email || '', bus: record.busId?.busNumber || '', route: record.routeId?.routeName || '', date: record.journeyDate, fare: record.totalAmount, seats: record.seatNumbers?.join(', ') || '—', payment: record.paymentStatus === 'DEMO' ? 'Demo payment · not actual payment' : record.paymentStatus ? normalizeStatus(record.paymentStatus) : 'No payment record', status: normalizeStatus(record.status) }
  if (entity === 'payments') return { ...record, id, booking: record.bookingId?.pnr || '', passenger: record.userId?.email || '', method: record.paymentMethod === 'DEMO_PAYMENT' ? 'DEMO PAYMENT — NOT ACTUAL PAYMENT' : normalizeStatus(record.paymentMethod), date: record.paidAt, status: record.paymentMethod === 'DEMO_PAYMENT' ? 'Demo · not actual payment' : normalizeStatus(record.status) }
  if (entity === 'group-reservations') return { ...record, id, contact: record.contactPerson, passengers: record.passengerCount, date: record.travelDate, route: record.routeId?.routeName || '', buses: record.requestedBuses, notes: record.adminNotes, status: normalizeStatus(record.status) }
  if (entity === 'routes') {
    const stops = Array.isArray(record.stopsArray)
      ? record.stopsArray
      : Array.isArray(record.stops)
        ? record.stops
        : String(record.stops || '')
            .split(',')
            .map((stop) => stop.trim())
            .filter(Boolean)
    return { ...record, id: record.id || record._id, stops, status: normalizeStatus(record.status) }
  }
  return { ...record, id: record.id || record._id, status: normalizeStatus(record.status) }
}

const toApiPayload = (entity, draft, previous) => {
  const merged = { ...(previous || {}), ...draft }
  if (entity === 'buses') {
    return {
      ...merged,
      busNumber: merged.number || merged.busNumber,
      registrationNumber: merged.registration || merged.registrationNumber,
      busName: merged.name || merged.busName,
      busType: merged.type || merged.busType,
      totalSeats: merged.seats ?? merged.totalSeats,
      busCategory: merged.category || merged.busCategory,
      currentCrowdStatus: merged.crowd || merged.currentCrowdStatus,
      status: String(merged.status || '').toUpperCase().replaceAll(' ', '_'),
    }
  }
  if (entity === 'routes') {
    const stops = Array.isArray(merged.stops)
      ? merged.stops
      : String(merged.stops || '').split(',').map((stop) => stop.trim()).filter(Boolean)
    return {
      ...merged,
      routeCode: merged.code || merged.routeCode,
      routeName: merged.name || merged.routeName,
      distanceKm: merged.distanceKm ?? merged.distance,
      durationMinutes: merged.durationMinutes ?? merged.duration,
      routeCategory: merged.category || merged.routeCategory,
      stops,
      status: String(merged.status || '').toUpperCase(),
    }
  }
  if (entity === 'schedules') {
    const fare = merged.baseFare ?? String(merged.fare || '').replace(/[^\d.]/g, '')
    const busChanged = previous && draft.bus !== undefined && draft.bus !== previous.bus
    const routeChanged = previous && draft.route !== undefined && draft.route !== previous.route
    const driverId = draft.driverId !== undefined ? draft.driverId : draft.driver !== undefined && draft.driver !== previous?.driver ? null : merged.driverId
    const conductorId = draft.conductorId !== undefined ? draft.conductorId : draft.conductor !== undefined && draft.conductor !== previous?.conductor ? null : merged.conductorId
    return {
      ...merged,
      busId: busChanged ? undefined : merged.busId,
      routeId: routeChanged ? undefined : merged.routeId,
      driverId,
      conductorId,
      date: merged.date || merged.travelDate,
      departure: merged.departure || merged.departureTime,
      arrival: merged.arrival || merged.arrivalTime,
      baseFare: Number(fare),
      status: String(merged.status || '').toUpperCase(),
    }
  }
  return merged
}

export const listAdminRecords = async (entity, options = {}) => {
  const { page = 1, limit = 100, search = '', assigned = '' } = options
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    ...(search.trim() ? { search: search.trim() } : {}),
  }).toString()
  const path = entity === 'staff' ? '/admin/drivers' : entity === 'group-reservations' ? '/admin/group-reservations' : `/admin/${entity}`
  if (entity === 'staff') {
    if (options.type) {
      const type = options.type === 'CONDUCTOR' ? 'conductors' : 'drivers'
      const extra = assigned && assigned !== 'all' ? `&assigned=${encodeURIComponent(assigned)}` : ''
      const response = await apiClient.get(`/admin/staff?${query}&type=${type === 'drivers' ? 'DRIVER' : 'CONDUCTOR'}${extra}`)
      return { rows: (response?.data || []).map((row) => normalizeAdminRecord(type, row)), pagination: response.pagination || { page, limit, total: response?.data?.length || 0 } }
    }
    const [drivers, conductors] = await Promise.all([apiClient.get(`/admin/drivers?${query}`), apiClient.get(`/admin/conductors?${query}`)])
    const rows = [...(drivers?.data || []), ...(conductors?.data || [])]
    return { rows: rows.map((row, index) => normalizeAdminRecord(index < (drivers?.data || []).length ? 'drivers' : 'conductors', row)), pagination: { page, limit: limit * 2, total: (drivers?.pagination?.total || 0) + (conductors?.pagination?.total || 0) } }
  }
  const response = await apiClient.get(`${path}?${query}`)
  const rows = response?.data ?? response?.results
  if (!Array.isArray(rows)) throw new Error(`The ${entity} endpoint returned an invalid response.`)
  return { rows: rows.map((row) => normalizeAdminRecord(entity, row)), pagination: response.pagination || { page, limit, total: rows.length } }
}

export const saveAdminRecord = async (entity, draft, previous) => {
  if (entity === 'maintenance') {
    const body = { busId: draft.busId || previous?.busId?._id || previous?.busId, workType: String(draft.type || draft.workType || previous?.type || '').toUpperCase().replaceAll(' ', '_'), startDate: draft.date || draft.startDate || previous?.date, completionDate: draft.completion || draft.completionDate || previous?.completion, cost: Number(String(draft.cost ?? previous?.cost ?? 0).replace(/[^\d.]/g, '')), description: draft.detail || draft.description || previous?.detail || '', status: String(draft.status || previous?.status || 'Scheduled').toUpperCase().replaceAll(' ', '_') }
    const response = previous ? await apiClient.put(`/admin/maintenance/${previous.id}`, body) : await apiClient.post('/admin/maintenance', body)
    return normalizeAdminRecord('maintenance', response.data)
  }
  if (entity === 'staff') {
    const type = draft.role === 'Conductor' || previous?.role === 'Conductor' ? 'conductors' : 'drivers'
    const id = previous?.id
    const body = type === 'drivers'
      ? { employeeId: draft.employeeId || draft.id, fullName: draft.name, phone: draft.phone, licenseNumber: draft.license, licenseExpiry: draft.expiry || undefined, experienceYears: Number(String(draft.experience || 0).replace(/[^\d.]/g, '')), status: String(draft.status || 'Active').toUpperCase(), ...(Object.hasOwn(draft, 'busId') ? { assignedBusId: draft.busId } : {}) }
      : id
        ? { fullName: draft.name, phone: draft.phone, conductorType: draft.conductorType, status: String(draft.status || 'Active').toUpperCase(), ...(Object.hasOwn(draft, 'busId') ? { assignedBusId: draft.busId } : {}) }
        : { employeeId: draft.employeeId, fullName: draft.name, phone: draft.phone, mobile: draft.phone, email: draft.email, password: draft.password, conductorType: draft.conductorType, ...(draft.busId ? { assignedBusId: draft.busId } : {}) }
    const response = !id && type === 'drivers'
      ? await apiClient.post('/admin/drivers', body)
      : !id
        ? await apiClient.post('/admin/conductors', body)
        : await apiClient.put(`/admin/${type}/${id}`, body)
    return normalizeAdminRecord(type, response.data)
  }
  const payload = toApiPayload(entity, draft, previous)
  const response = previous?.id || previous?._id
    ? await apiClient.put(`/admin/${entity}/${previous.id || previous._id}`, payload)
    : await apiClient.post(`/admin/${entity}`, payload)
  if (!response?.data) throw new Error(`The ${entity} endpoint returned no saved record.`)
  return normalizeAdminRecord(entity, response.data)
}

export const updateAdminRecord = async (entity, record, changes) => {
  const status = String(changes.status || '').toUpperCase().replaceAll(' ', '_')
  if (entity === 'users') {
    const response = await apiClient.patch(`/admin/users/${record.id}/status`, { status })
    return normalizeAdminRecord(entity, response.data)
  }
  if (entity === 'group-reservations') {
    const response = await apiClient.patch(`/admin/group-reservations/${record.id}`, { status, adminNotes: changes.notes ?? record.notes ?? '' })
    return normalizeAdminRecord(entity, response.data)
  }
  if (entity === 'staff') {
    const type = record.role === 'Conductor' ? 'conductors' : 'drivers'
    const response = type === 'drivers'
      ? await apiClient.put(`/admin/drivers/${record.id}`, { status })
      : await apiClient.put(`/admin/conductors/${record.id}`, { status })
    return normalizeAdminRecord(type, response.data)
  }
  if (entity === 'maintenance') return saveAdminRecord(entity, { ...record, ...changes }, record)
  const response = await apiClient.put(
    `/admin/${entity}/${record.id || record._id}`,
    toApiPayload(entity, { ...record, ...changes }, record),
  )
  if (!response?.data) throw new Error(`The ${entity} endpoint returned no updated record.`)
  return normalizeAdminRecord(entity, response.data)
}

export const deleteAdminRecord = async (entity, record) =>
  apiClient.delete(`/admin/${entity}/${record.id || record._id}`)

export const getAdminDashboard = () => apiClient.get('/admin/dashboard')
export const getAdminReport = (from, to) => apiClient.get(`/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)

export const getAdminCrowd = () => apiClient.get('/admin/crowd')
export const getAdminSos = (status = '') => apiClient.get(`/admin/sos${status ? `?status=${encodeURIComponent(status)}` : ''}`)
export const updateAdminSos = (id, status, adminNote = '') => apiClient.request(`/admin/sos/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status, adminNote } })
export const getAdminContactMessages = () => apiClient.get('/admin/contact-messages?limit=100')
export const updateAdminContactMessage = (id, status) => apiClient.request(`/admin/contact-messages/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } })
export const resetConductorPassword = (id, password) => apiClient.post(`/admin/conductors/${encodeURIComponent(id)}/reset-password`, { password })

export const getAdminRefunds = (status = '') => apiClient.get(`/admin/refunds${status ? `?status=${encodeURIComponent(status)}` : ''}`)
export const processAdminRefund = (id) => apiClient.post(`/admin/refunds/${encodeURIComponent(id)}/process`, {})
export const settleAdminRefundManually = (id) => apiClient.post(`/admin/refunds/${encodeURIComponent(id)}/settle-manually`, {})

export const getAdminLiveBuses = () => apiClient.get('/admin/live-buses')
export const getAdminBusTypes = () => apiClient.get('/admin/buses/types')
export const getAdminAlerts = () => apiClient.get('/admin/alerts')
