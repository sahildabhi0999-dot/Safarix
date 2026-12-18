import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CAlert,
  CCard,
  CCardBody,
  CCardHeader,
  CCol,
  CProgress,
  CRow,
  CTable,
  CTableBody,
  CTableDataCell,
  CTableHead,
  CTableHeaderCell,
  CTableRow,
} from '@coreui/react'
import BarChart from '../components/safarix/BarChart'
import SectionTitle from '../components/safarix/SectionTitle'
import StatCard from '../components/safarix/StatCard'
import { pageTitles } from '../data/safarixConfig'
import { getAdminDashboard } from '../utils/adminApi'

const Dashboard = () => {
  const [overview, setOverview] = useState(null)
  const [state, setState] = useState('loading')

  useEffect(() => {
    let active = true
    getAdminDashboard()
      .then((response) => {
        if (!active) return
        if (response?.data?.totals) {
          setOverview(response.data)
          setState('loaded')
        } else setState('error')
      })
      .catch(() => active && setState('error'))
    return () => { active = false }
  }, [])

  const totals = overview?.totals
  const daily = overview?.dailyBookings || []
  const cards = useMemo(() => totals ? [
    { label: 'Total Users', value: totals.users.toLocaleString(), change: 'Database total', icon: '👤', tone: 'blue' },
    { label: 'Total Buses', value: totals.buses.toLocaleString(), change: 'Database total', icon: '🚌', tone: 'indigo' },
    { label: 'Active Buses', value: totals.activeBuses.toLocaleString(), change: `${totals.buses ? Math.round(totals.activeBuses / totals.buses * 100) : 0}% fleet active`, icon: '🟢', tone: 'green' },
    { label: "Today's Bookings", value: totals.todayBookings.toLocaleString(), change: 'Database total', icon: '🎟️', tone: 'orange' },
    { label: "Today's Revenue", value: `₹${Number(totals.todayRevenue).toLocaleString('en-IN')}`, change: 'Successful payments today', icon: '💰', tone: 'green' },
    { label: 'Active Schedules', value: totals.activeSchedules.toLocaleString(), change: `${totals.routes} routes`, icon: '⏱️', tone: 'blue' },
    { label: 'Delayed Buses', value: totals.delayedSchedules.toLocaleString(), change: 'Delayed schedules', icon: '⚠️', tone: 'orange' },
    { label: 'High Crowd Buses', value: totals.highCrowdBuses.toLocaleString(), change: 'High or full crowd state', icon: '🔥', tone: 'red' },
  ] : [], [totals])

  const activePercent = totals?.buses ? Math.round(totals.activeBuses / totals.buses * 100) : 0

  return (
    <>
      <SectionTitle title={pageTitles.dashboard} subtitle="Your transport network at a glance. Here’s what’s happening today." />
      {state === 'loading' && <CAlert color="info">Loading dashboard totals from the backend…</CAlert>}
      {state === 'error' && <CAlert color="danger">Dashboard totals are unavailable. No demo totals are shown.</CAlert>}
      <CRow className="g-3 mb-4 dashboard-content-row">
        {cards.map((item) => <CCol xs={12} sm={6} xl={3} key={item.label}><StatCard item={item} /></CCol>)}
      </CRow>
      <CRow className="g-3 mb-4 dashboard-content-row">
        <CCol xl={8} className="dashboard-column">
          <BarChart title="🎟️ Daily bookings" values={daily.map((item) => item.bookings)} labels={daily.map((item) => item.label)} />
        </CCol>
        <CCol xl={4} className="dashboard-column">
          <CCard className="h-100 chart-card">
            <CCardHeader>🚌 Active fleet share</CCardHeader>
            <CCardBody>
              <div className="utilization"><strong>{activePercent}%</strong><span>{totals?.activeBuses || 0} of {totals?.buses || 0} buses active</span></div>
              <CProgress value={activePercent} color="primary" className="mb-4" />
              <div className="d-flex justify-content-between py-2 border-bottom"><span>On route / active</span><strong>{totals?.activeBuses || 0}</strong></div>
              <div className="d-flex justify-content-between py-2 border-bottom"><span>At depot / inactive</span><strong>{Math.max(0, (totals?.buses || 0) - (totals?.activeBuses || 0) - (totals?.maintenanceBuses || 0))}</strong></div>
              <div className="d-flex justify-content-between py-2"><span>Maintenance</span><strong>{totals?.maintenanceBuses || 0}</strong></div>
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>
      <CRow className="g-3 mb-4 dashboard-content-row">
        <CCol xl={8} className="dashboard-column">
          <CCard className="h-100 chart-card dashboard-card">
            <CCardHeader>📡 Live operations <small className="text-body-secondary">(GPS feed unavailable)</small><Link className="float-end small" to="/admin/live-tracking">View network →</Link></CCardHeader>
            <CCardBody className="p-0 dashboard-chart-body">
              <div className="table-responsive">
                <CTable hover align="middle" className="mb-0 dashboard-live-table">
                  <CTableHead><CTableRow>{['Bus', 'Route', 'Location', 'Next stop', 'ETA', 'Progress', 'Occupancy', 'Status'].map((label) => <CTableHeaderCell key={label}>{label}</CTableHeaderCell>)}</CTableRow></CTableHead>
                  <CTableBody><CTableRow><CTableDataCell colSpan={8} className="text-center py-5 text-body-secondary">The backend does not provide live location, ETA, progress or occupancy data.</CTableDataCell></CTableRow></CTableBody>
                </CTable>
              </div>
            </CCardBody>
          </CCard>
        </CCol>
        <CCol xl={4} className="dashboard-column">
          <CCard className="h-100 chart-card dashboard-card">
            <CCardHeader>⚡ Quick actions</CCardHeader>
            <CCardBody className="quick-actions">
              {[
                ['＋', 'Add a bus', '/admin/buses'], ['⌖', 'Plan a route', '/admin/routes'],
                ['◷', 'Create schedule', '/admin/schedules'], ['▣', 'Review bookings', '/admin/bookings'],
                ['⌁', 'Live tracking', '/admin/live-tracking'],
              ].map(([symbol, label, to]) => <Link key={label} to={to}><span>{symbol}</span>{label}<b>→</b></Link>)}
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>
      <CRow className="g-3 dashboard-content-row">
        <CCol md={4}><CCard className="alert-card"><CCardBody><div>⚠️ Delayed schedules <strong>{totals?.delayedSchedules || 0}</strong></div><small>Current database count</small></CCardBody></CCard></CCol>
        <CCol md={4}><CCard className="alert-card"><CCardBody><div>🔥 High crowd buses <strong>{totals?.highCrowdBuses || 0}</strong></div><small>High or full crowd status</small></CCardBody></CCard></CCol>
        <CCol md={4}><CCard className="alert-card"><CCardBody><div>🆘 Active SOS requests <strong>{totals?.openSosAlerts ?? 0}</strong></div><small>Open alerts — see SOS Alerts</small></CCardBody></CCard></CCol>
      </CRow>
    </>
  )
}

export default Dashboard
