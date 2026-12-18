import React, { useEffect, useMemo, useState } from 'react'
import {
  CAlert,
  CBadge,
  CButton,
  CCard,
  CCardBody,
  CTable,
  CTableBody,
  CTableDataCell,
  CTableHead,
  CTableHeaderCell,
  CTableRow,
} from '@coreui/react'
import LiveLocationMap from '../components/safarix/LiveLocationMap'
import SectionTitle from '../components/safarix/SectionTitle'
import { getAdminSos, updateAdminSos } from '../utils/adminApi'

const COLOR = { OPEN: 'danger', ACKNOWLEDGED: 'warning', RESOLVED: 'success' }
const PIN_COLOR = { OPEN: '#dc3545', ACKNOWLEDGED: '#d97706', RESOLVED: '#198754' }

const SosAlerts = () => {
  const [rows, setRows] = useState([])
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [focusedId, setFocusedId] = useState(null)

  const load = () =>
    getAdminSos()
      .then((response) => {
        setRows(Array.isArray(response?.data) ? response.data : [])
        setState('loaded')
      })
      .catch(() => setState('error'))
  useEffect(() => {
    load()
  }, [])

  const change = async (row, status) => {
    setError('')
    try {
      await updateAdminSos(row._id, status)
      await load()
    } catch (err) {
      setError(err.message || 'Could not update the alert.')
    }
  }

  const mapMarkers = useMemo(
    () =>
      rows
        .filter((row) => row.latitude != null && row.longitude != null)
        .map((row) => ({
          id: row._id,
          latitude: row.latitude,
          longitude: row.longitude,
          badge: 'SOS',
          color: PIN_COLOR[row.status] || '#dc3545',
          title: `${row.userId?.email || 'Passenger'} (${row.status})`,
          subtitle: row.message || row.busId?.busNumber || 'Emergency alert',
        })),
    [rows],
  )

  return (
    <>
      <SectionTitle
        title="🆘 SOS Alerts"
        subtitle="Emergency alerts sent by passengers with their booking and location."
      />
      {state === 'loading' && <CAlert color="info">Loading SOS alerts…</CAlert>}
      {state === 'error' && (
        <CAlert color="danger">
          Could not load SOS alerts. Refresh or check the API connection.
        </CAlert>
      )}
      {error && <CAlert color="danger">{error}</CAlert>}
      {state === 'loaded' && rows.length === 0 && <CAlert color="secondary">No SOS alerts.</CAlert>}
      {mapMarkers.length > 0 && (
        <CCard className="mb-3">
          <CCardBody>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <strong>SOS Locations Map</strong>
              {focusedId && (
                <CButton
                  size="sm"
                  color="secondary"
                  variant="outline"
                  onClick={() => setFocusedId(null)}
                >
                  Show all alerts
                </CButton>
              )}
            </div>
            <LiveLocationMap markers={mapMarkers} focusedId={focusedId} height={280} zoom={16} />
          </CCardBody>
        </CCard>
      )}
      {rows.length > 0 && (
        <CCard>
          <CCardBody className="table-responsive">
            <CTable hover align="middle">
              <CTableHead>
                <CTableRow>
                  <CTableHeaderCell>Time</CTableHeaderCell>
                  <CTableHeaderCell>Passenger</CTableHeaderCell>
                  <CTableHeaderCell>Bus / PNR</CTableHeaderCell>
                  <CTableHeaderCell>Location</CTableHeaderCell>
                  <CTableHeaderCell>Message</CTableHeaderCell>
                  <CTableHeaderCell>Status</CTableHeaderCell>
                  <CTableHeaderCell>Actions</CTableHeaderCell>
                </CTableRow>
              </CTableHead>
              <CTableBody>
                {rows.map((row) => (
                  <CTableRow key={row._id}>
                    <CTableDataCell>{new Date(row.createdAt).toLocaleString()}</CTableDataCell>
                    <CTableDataCell>
                      {row.userId?.email || '—'}
                      <br />
                      <small>{row.userId?.mobile || ''}</small>
                    </CTableDataCell>
                    <CTableDataCell>
                      {row.busId?.busNumber || '—'}
                      <br />
                      <small>{row.bookingId?.pnr || ''}</small>
                    </CTableDataCell>
                    <CTableDataCell>
                      {row.latitude != null && row.longitude != null ? (
                        <div className="d-flex flex-column gap-1">
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${row.latitude}&mlon=${row.longitude}#map=16/${row.latitude}/${row.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {row.latitude.toFixed(4)}, {row.longitude.toFixed(4)}
                          </a>
                          <CButton
                            size="sm"
                            color="primary"
                            variant={focusedId === row._id ? undefined : 'outline'}
                            onClick={() => setFocusedId(focusedId === row._id ? null : row._id)}
                          >
                            {focusedId === row._id ? 'Focused' : 'Focus'}
                          </CButton>
                        </div>
                      ) : (
                        'Not shared'
                      )}
                    </CTableDataCell>
                    <CTableDataCell>{row.message || '—'}</CTableDataCell>
                    <CTableDataCell>
                      <CBadge color={COLOR[row.status]}>{row.status}</CBadge>
                    </CTableDataCell>
                    <CTableDataCell className="d-flex gap-2">
                      {row.status === 'OPEN' && (
                        <CButton
                          size="sm"
                          color="warning"
                          onClick={() => change(row, 'ACKNOWLEDGED')}
                        >
                          Acknowledge
                        </CButton>
                      )}
                      {row.status !== 'RESOLVED' && (
                        <CButton size="sm" color="success" onClick={() => change(row, 'RESOLVED')}>
                          Resolve
                        </CButton>
                      )}
                    </CTableDataCell>
                  </CTableRow>
                ))}
              </CTableBody>
            </CTable>
          </CCardBody>
        </CCard>
      )}
    </>
  )
}
export default SosAlerts
