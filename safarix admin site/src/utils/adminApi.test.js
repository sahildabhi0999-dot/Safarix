import assert from 'node:assert/strict'
import test from 'node:test'
import apiClient from './apiClient.js'
import { listAdminRecords, normalizeAdminRecord, saveAdminRecord } from './adminApi.js'

test('filtered staff records use the requested backend staff type', async () => {
  const originalGet = apiClient.get
  const calls = []
  apiClient.get = async (path) => {
    calls.push(path)
    return { success: true, data: [{ _id: 'conductor-1', fullName: 'Conductor One', status: 'ACTIVE' }] }
  }

  try {
    const result = await listAdminRecords('staff', { type: 'CONDUCTOR', page: 2, limit: 25, search: 'One' })
    assert.deepEqual(calls, ['/admin/staff?page=2&limit=25&search=One&type=CONDUCTOR'])
    assert.equal(result.rows[0].role, 'Conductor')
    assert.equal(result.rows[0].name, 'Conductor One')
    assert.deepEqual(result.pagination, { page: 2, limit: 25, total: 1 })
  } finally {
    apiClient.get = originalGet
  }
})

test('unfiltered staff records combine driver and conductor endpoints', async () => {
  const originalGet = apiClient.get
  const calls = []
  apiClient.get = async (path) => {
    calls.push(path)
    if (path.startsWith('/admin/drivers?')) return { data: [{ _id: 'driver-1', fullName: 'Driver One' }], pagination: { total: 1 } }
    return { data: [{ _id: 'conductor-1', fullName: 'Conductor One' }], pagination: { total: 1 } }
  }

  try {
    const result = await listAdminRecords('staff')
    assert.equal(calls.length, 2)
    assert.deepEqual(result.rows.map(({ role }) => role), ['Driver', 'Conductor'])
    assert.equal(result.pagination.total, 2)
  } finally {
    apiClient.get = originalGet
  }
})

test('new conductors use the Admin creation endpoint and map account fields', async () => {
  const originalPost = apiClient.post
  let called
  apiClient.post = async (path, body) => {
    called = { path, body }
    return { success: true, data: { _id: 'conductor-2', employeeId: body.employeeId, fullName: body.fullName, status: 'ACTIVE' } }
  }

  try {
    const record = await saveAdminRecord('staff', {
      role: 'Conductor', employeeId: 'C-02', name: 'Conductor Two', phone: '9876543210',
      email: 'conductor@example.test', password: 'passphrase-123', conductorType: 'LOCAL', busId: 'bus-2',
    })
    assert.equal(called.path, '/admin/conductors')
    assert.deepEqual(called.body, {
      employeeId: 'C-02', fullName: 'Conductor Two', phone: '9876543210', mobile: '9876543210',
      email: 'conductor@example.test', password: 'passphrase-123', conductorType: 'LOCAL', assignedBusId: 'bus-2',
    })
    assert.equal(record.role, 'Conductor')
    assert.equal(record.name, 'Conductor Two')
  } finally {
    apiClient.post = originalPost
  }
})

test('demo payment is labeled as simulated in Admin booking and payment records', () => {
  const booking = normalizeAdminRecord('bookings', { _id: 'booking-1', pnr: 'GSDEMO1', paymentStatus: 'DEMO', status: 'CONFIRMED' })
  const payment = normalizeAdminRecord('payments', { _id: 'payment-1', paymentMethod: 'DEMO_PAYMENT', status: 'DEMO', transactionId: 'DEMO_PAYMENT_booking-1' })
  assert.equal(booking.payment, 'Demo payment · not actual payment')
  assert.equal(payment.method, 'DEMO PAYMENT — NOT ACTUAL PAYMENT')
  assert.equal(payment.status, 'Demo · not actual payment')
})
