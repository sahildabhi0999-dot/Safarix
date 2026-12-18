import React, { useEffect, useState } from 'react'
import { CAlert, CBadge, CButton, CCard, CCardBody, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from '@coreui/react'
import SectionTitle from '../components/safarix/SectionTitle'
import { getAdminContactMessages, updateAdminContactMessage } from '../utils/adminApi'

const COLOR = { NEW: 'danger', READ: 'warning', RESOLVED: 'success' }

const ContactMessages = () => {
  const [rows, setRows] = useState([])
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')

  const load = () => getAdminContactMessages()
    .then((response) => { setRows(Array.isArray(response?.data) ? response.data : []); setState('loaded') })
    .catch(() => setState('error'))
  useEffect(() => { load() }, [])

  const change = async (row, status) => {
    setError('')
    try { await updateAdminContactMessage(row._id, status); await load() } catch (err) { setError(err.message || 'Could not update the message.') }
  }

  return (
    <>
      <SectionTitle title="✉️ Contact Messages" subtitle="Messages sent from the passenger Contact page." />
      {state === 'loading' && <CAlert color="info">Loading messages…</CAlert>}
      {state === 'error' && <CAlert color="danger">Could not load messages. Refresh or check the API connection.</CAlert>}
      {error && <CAlert color="danger">{error}</CAlert>}
      {state === 'loaded' && rows.length === 0 && <CAlert color="secondary">No messages yet.</CAlert>}
      {rows.length > 0 && (
        <CCard><CCardBody className="table-responsive">
          <CTable hover align="middle">
            <CTableHead><CTableRow>
              <CTableHeaderCell>Received</CTableHeaderCell><CTableHeaderCell>From</CTableHeaderCell><CTableHeaderCell>Subject</CTableHeaderCell>
              <CTableHeaderCell>Message</CTableHeaderCell><CTableHeaderCell>Status</CTableHeaderCell><CTableHeaderCell>Actions</CTableHeaderCell>
            </CTableRow></CTableHead>
            <CTableBody>
              {rows.map((row) => (
                <CTableRow key={row._id}>
                  <CTableDataCell>{new Date(row.createdAt).toLocaleString()}</CTableDataCell>
                  <CTableDataCell>{row.name}<br /><small>{row.email}{row.phone ? ` · ${row.phone}` : ''}</small></CTableDataCell>
                  <CTableDataCell>{row.subject}</CTableDataCell>
                  <CTableDataCell style={{ maxWidth: 360, whiteSpace: 'pre-wrap' }}>{row.message}</CTableDataCell>
                  <CTableDataCell><CBadge color={COLOR[row.status]}>{row.status}</CBadge></CTableDataCell>
                  <CTableDataCell className="d-flex gap-2">
                    {row.status === 'NEW' && <CButton size="sm" color="warning" onClick={() => change(row, 'READ')}>Mark read</CButton>}
                    {row.status !== 'RESOLVED' && <CButton size="sm" color="success" onClick={() => change(row, 'RESOLVED')}>Resolve</CButton>}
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
export default ContactMessages
