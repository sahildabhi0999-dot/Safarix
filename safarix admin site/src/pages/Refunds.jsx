import React, { useEffect, useState } from 'react'
import { CAlert, CBadge, CButton, CCard, CCardBody, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from '@coreui/react'
import SectionTitle from '../components/safarix/SectionTitle'
import { getAdminRefunds, processAdminRefund, settleAdminRefundManually } from '../utils/adminApi'

const COLOR = { PENDING: 'warning', FAILED: 'danger', PROCESSED: 'success' }

const Refunds = () => {
  const [rows, setRows] = useState([])
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const load = () => getAdminRefunds()
    .then((response) => { setRows(Array.isArray(response?.data) ? response.data : []); setState('loaded') })
    .catch(() => setState('error'))
  useEffect(() => { load() }, [])

  const run = async (row, action) => {
    setError(''); setBusyId(row._id)
    try { await action(row._id); await load() } catch (err) { setError(err.message || 'Refund action failed.'); await load() } finally { setBusyId('') }
  }

  return (
    <>
      <SectionTitle title="💸 Refunds" subtitle="Cancellations whose refund is still pending or failed. Process through the payment provider, or settle manually." />
      {state === 'loading' && <CAlert color="info">Loading refunds…</CAlert>}
      {state === 'error' && <CAlert color="danger">Could not load refunds. Refresh or check the API connection.</CAlert>}
      {error && <CAlert color="danger">{error}</CAlert>}
      {state === 'loaded' && rows.length === 0 && <CAlert color="success">No refunds waiting.</CAlert>}
      {rows.length > 0 && (
        <CCard><CCardBody className="table-responsive">
          <CTable hover align="middle">
            <CTableHead><CTableRow>
              <CTableHeaderCell>Cancelled</CTableHeaderCell><CTableHeaderCell>PNR</CTableHeaderCell><CTableHeaderCell>Passenger</CTableHeaderCell>
              <CTableHeaderCell>Refund</CTableHeaderCell><CTableHeaderCell>Status</CTableHeaderCell><CTableHeaderCell>Actions</CTableHeaderCell>
            </CTableRow></CTableHead>
            <CTableBody>
              {rows.map((row) => (
                <CTableRow key={row._id}>
                  <CTableDataCell>{new Date(row.cancelledAt).toLocaleString()}</CTableDataCell>
                  <CTableDataCell>{row.bookingId?.pnr || '—'}</CTableDataCell>
                  <CTableDataCell>{row.userId?.email || '—'}<br /><small>{row.userId?.mobile || ''}</small></CTableDataCell>
                  <CTableDataCell>₹{row.refundAmount}{row.refundFailureReason ? <><br /><small className="text-danger">{row.refundFailureReason}</small></> : null}</CTableDataCell>
                  <CTableDataCell><CBadge color={COLOR[row.refundStatus]}>{row.refundStatus}</CBadge></CTableDataCell>
                  <CTableDataCell className="d-flex gap-2">
                    <CButton size="sm" color="primary" disabled={busyId === row._id} onClick={() => run(row, processAdminRefund)}>Process via provider</CButton>
                    <CButton size="sm" color="light" disabled={busyId === row._id} onClick={() => { if (window.confirm('Mark this refund as already paid outside the provider?')) run(row, settleAdminRefundManually) }}>Settled manually</CButton>
                  </CTableDataCell>
                </CTableRow>
              ))}
            </CTableBody>
          </CTable>
        </CCardBody></CCard>
      )}
    </>
  )
}
export default Refunds
