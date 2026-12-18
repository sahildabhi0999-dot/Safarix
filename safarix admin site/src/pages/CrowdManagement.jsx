import React, { useEffect, useState } from 'react'
import { CAlert, CBadge, CCard, CCardBody, CCardHeader, CCol, CProgress, CRow } from '@coreui/react'
import SectionTitle from '../components/safarix/SectionTitle'
import StatCard from '../components/safarix/StatCard'
import { pageTitles } from '../data/safarixConfig'
import { getAdminCrowd } from '../utils/adminApi'

const LEVEL_COLOR = { LOW: 'success', MEDIUM: 'info', HIGH: 'warning', FULL: 'danger' }

const CrowdManagement = () => {
  const [state, setState] = useState('loading')
  const [rows, setRows] = useState([])

  const load = () => {
    setState('loading')
    return getAdminCrowd()
      .then((response) => { setRows(Array.isArray(response?.data) ? response.data : []); setState('loaded') })
      .catch(() => setState('error'))
  }
  useEffect(() => { load() }, [])

  const average = rows.length ? Math.round(rows.reduce((sum, row) => sum + row.occupancyPercentage, 0) / rows.length) : 0
  const metrics = [
    { label: 'Buses reporting', value: String(rows.length), change: 'Latest conductor report per bus', icon: '🚌', tone: 'blue' },
    { label: 'Average occupancy', value: `${average}%`, change: 'Across reporting buses', icon: '💺', tone: 'green' },
    { label: 'High crowd alerts', value: String(rows.filter((row) => row.crowdLevel === 'HIGH').length), change: '70% to 99% full', icon: '🔥', tone: 'orange' },
    { label: 'Full buses', value: String(rows.filter((row) => row.crowdLevel === 'FULL').length), change: 'At capacity', icon: '🔴', tone: 'red' },
  ]

  return (
    <>
      <SectionTitle title={pageTitles['crowd-management']} subtitle="Passenger counts reported by conductors on running trips." />
      {state === 'loading' && <CAlert color="info">Loading crowd reports from the backend…</CAlert>}
      {state === 'error' && <CAlert color="danger">Could not load crowd reports. Refresh or check the API connection.</CAlert>}
      {state === 'loaded' && rows.length === 0 && <CAlert color="secondary">No crowd reports yet. Conductors submit them from the trip dashboard while a trip is running.</CAlert>}
      <CRow className="g-3 mb-4">
        {metrics.map((metric) => (
          <CCol md={6} xl={3} key={metric.label}><StatCard item={metric} /></CCol>
        ))}
      </CRow>
      <CCard className="chart-card">
        <CCardHeader>🚌 Latest crowd report per bus</CCardHeader>
        <CCardBody className="occupancy-list">
          {rows.map((row) => (
            <article className="crowd-bus-row" key={row._id}>
              <div className="crowd-bus-overview">
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <strong>Bus {row.bus?.busNumber || '—'}</strong>
                    <small>{row.bus?.busName || ''}</small>
                  </div>
                  <CBadge color={LEVEL_COLOR[row.crowdLevel] || 'secondary'}>{row.crowdLevel}</CBadge>
                </div>
                <div className="seat-metrics">
                  <div><small>Capacity</small><strong>{row.bus?.totalSeats ?? '—'}</strong></div>
                  <div><small>On board</small><strong>{row.passengerCount}</strong></div>
                  <div><small>Occupancy</small><strong>{row.occupancyPercentage}%</strong></div>
                  <div><small>Reported</small><strong>{new Date(row.timestamp).toLocaleTimeString()}</strong></div>
                </div>
                <CProgress value={row.occupancyPercentage} color={row.occupancyPercentage >= 70 ? 'warning' : 'primary'} aria-label={`Bus ${row.bus?.busNumber} is ${row.occupancyPercentage} percent occupied`} />
              </div>
            </article>
          ))}
        </CCardBody>
      </CCard>
    </>
  )
}
export default CrowdManagement
