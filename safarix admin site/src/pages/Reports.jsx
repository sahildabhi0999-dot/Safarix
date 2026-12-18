import React, { useEffect, useMemo, useState } from 'react'
import { CAlert, CButton, CCard, CCardBody, CCardHeader, CCol, CFormInput, CProgress, CRow } from '@coreui/react'
import BarChart from '../components/safarix/BarChart'
import SectionTitle from '../components/safarix/SectionTitle'
import StatCard from '../components/safarix/StatCard'
import { pageTitles } from '../data/safarixConfig'
import exportSafarixReport from '../utils/exportSafarixReport'
import { getAdminReport } from '../utils/adminApi'

const toDate = (date) => date.toISOString().slice(0, 10)
const shiftDate = (date, days) => { const next = new Date(date); next.setUTCDate(next.getUTCDate() + days); return next }
const Reports = () => {
  const [period, setPeriod] = useState('This Week')
  const [dateRange, setDateRange] = useState(() => ({ from: toDate(shiftDate(new Date(), -6)), to: toDate(new Date()) }))
  const [report, setReport] = useState(null)
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const range = useMemo(() => {
    const now = new Date()
    if (period === 'Today') return { from: toDate(now), to: toDate(now) }
    if (period === 'This Month') return { from: toDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))), to: toDate(now) }
    if (period === 'This Week') return { from: toDate(shiftDate(now, -6)), to: toDate(now) }
    return dateRange
  }, [period, dateRange])
  useEffect(() => {
    if (!range.from || !range.to || range.from > range.to) { setState('error'); setError('Choose a valid date range.'); return }
    let active = true
    setState('loading'); setError('')
    getAdminReport(range.from, range.to).then((response) => {
      if (active) { setReport(response?.data || null); setState('loaded') }
    }).catch((err) => { if (active) { setError(err.message || 'Could not load report data.'); setState('error') } })
    return () => { active = false }
  }, [range])
  const days = useMemo(() => {
    if (!range.from || !range.to || range.from > range.to) return []
    const from = new Date(`${range.from}T00:00:00Z`), to = new Date(`${range.to}T00:00:00Z`), output = []
    for (let cursor = from; cursor <= to && output.length < 366; cursor.setUTCDate(cursor.getUTCDate() + 1)) output.push(toDate(cursor))
    return output
  }, [range])
  const daily = days.map((date) => report?.daily?.find((row) => row.date === date) || { date, bookings: 0, revenue: 0 })
  const routes = report?.routeDemand || []
  const topRoute = routes.find((route) => route.bookings > 0)
  const reportRows = routes.map((route) => ({ route: route.name, bookings: route.bookings, revenue: 'Unavailable' }))
  const exportReport = () => exportSafarixReport({ title: 'Analytics Report', columns: [{ key: 'route', label: 'Route' }, { key: 'bookings', label: 'Bookings' }, { key: 'revenue', label: 'Revenue' }], rows: reportRows, filters: [range.from + ' to ' + range.to], stripTitlePrefix: false, summary: `${report?.totalBookings ?? 0} bookings · INR ${Number(report?.totalRevenue || 0).toLocaleString()} paid revenue` })
  return <>
    <SectionTitle title={pageTitles.reports} subtitle="Database-backed bookings and paid revenue for the selected period." onExport={state === 'loaded' ? exportReport : undefined} />
    <CAlert color="info">Date ranges use UTC. Bookings are counted by booking creation date, excluding cancelled records. Revenue includes only PAID payment records by paid date. Fleet utilization is unavailable because no reliable trip telemetry feed exists.</CAlert>
    <div className="d-flex gap-2 mb-3">{['Today', 'This Week', 'This Month', 'Custom Date'].map((value) => <CButton key={value} color={period === value ? 'primary' : 'light'} className={period === value ? '' : 'border'} size="sm" onClick={() => setPeriod(value)}>{value}</CButton>)}</div>
    {period === 'Custom Date' && <div className="d-flex gap-2 mb-3"><CFormInput aria-label="Start date" type="date" value={dateRange.from} onChange={(event) => setDateRange({ ...dateRange, from: event.target.value })} /><CFormInput aria-label="End date" type="date" value={dateRange.to} onChange={(event) => setDateRange({ ...dateRange, to: event.target.value })} /></div>}
    {state === 'loading' && <CAlert color="info">Loading report data…</CAlert>}{state === 'error' && <CAlert color="danger">{error}</CAlert>}
    {state === 'loaded' && <>
      <CRow className="g-3 mb-4">{[
        { label: 'Bookings', value: Number(report?.totalBookings || 0).toLocaleString(), change: `${range.from} to ${range.to}`, icon: '🎟️', tone: 'blue' },
        { label: 'Paid revenue', value: '₹' + Number(report?.totalRevenue || 0).toLocaleString('en-IN'), change: 'PAID records only', icon: '💰', tone: 'green' },
        { label: 'Popular route', value: topRoute?.code || '—', change: topRoute?.name || 'No bookings in range', icon: '🔥', tone: 'orange' },
        { label: 'Fleet utilization', value: 'Unavailable', change: 'No reliable telemetry feed', icon: '🚌', tone: 'indigo' },
      ].map((item) => <CCol md={6} xl={3} key={item.label}><StatCard item={item} /></CCol>)}</CRow>
      <CRow className="g-3 mb-4"><CCol xl={6}><BarChart title="🎟️ Booking volume" values={daily.map((item) => item.bookings)} labels={daily.map((item) => item.date.slice(5))} /></CCol><CCol xl={6}><BarChart title="💰 Paid revenue" values={daily.map((item) => item.revenue)} labels={daily.map((item) => item.date.slice(5))} color="success" /></CCol></CRow>
      <CCard className="chart-card"><CCardHeader>🧭 Route demand snapshot</CCardHeader><CCardBody>{!routes.length || routes.every((route) => !route.bookings) ? <div className="text-body-secondary py-3">No non-cancelled bookings in this date range.</div> : routes.filter((route) => route.bookings > 0).map((route) => <div className="report-route" key={route.routeId}><strong>{route.name}</strong><span>{route.bookings.toLocaleString()} bookings</span><CProgress value={Math.max(3, Math.min(100, (route.bookings / Math.max(1, routes[0]?.bookings || 0)) * 100))} /></div>)}</CCardBody></CCard>
    </>}
  </>
}
export default Reports
