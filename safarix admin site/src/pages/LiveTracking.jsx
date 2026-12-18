import React, { useMemo, useState } from 'react'
import { CAlert, CBadge, CButton, CCard, CCardBody, CCol, CRow } from '@coreui/react'
import LiveLocationMap from '../components/safarix/LiveLocationMap'
import SectionTitle from '../components/safarix/SectionTitle'
import { useSafarix } from '../context/SafarixContext'
import { pageTitles, statusColor } from '../data/safarixConfig'

const SIGNAL = {
  LIVE: { label: 'Live', color: 'success' },
  DELAYED_SIGNAL: { label: 'Signal delayed', color: 'warning' },
  OFFLINE: { label: 'Offline', color: 'secondary' },
  UNAVAILABLE: { label: 'No location yet', color: 'secondary' },
}

const PIN_COLOR = {
  LIVE: '#198754',
  DELAYED_SIGNAL: '#d97706',
  OFFLINE: '#6c757d',
}

const LiveTracking = () => {
  const { liveTracking: buses, liveTrackingStatus } = useSafarix()
  const [focusedBusId, setFocusedBusId] = useState(null)
  const reporting = buses.filter(
    (bus) => bus.latitude != null && ['LIVE', 'DELAYED_SIGNAL'].includes(bus.signal),
  ).length

  const mapMarkers = useMemo(
    () =>
      buses
        .filter((bus) => bus.latitude != null && bus.longitude != null)
        .map((bus) => ({
          id: `${bus.number}-${bus.departureTime}`,
          latitude: bus.latitude,
          longitude: bus.longitude,
          badge: bus.number,
          color: PIN_COLOR[bus.signal] || '#2368DE',
          title: `Bus ${bus.number} · ${bus.name || 'Service'}`,
          subtitle: `${bus.routeLabel || bus.route}${bus.speed != null ? ` · ${bus.speed} km/h` : ''}`,
        })),
    [buses],
  )

  return (
    <>
      <SectionTitle
        title={pageTitles['live-tracking']}
        subtitle="Buses on running trips and the last location their conductor reported. Refreshes every 15 seconds."
      />
      {liveTrackingStatus === 'loading' && <CAlert color="info">Loading live buses…</CAlert>}
      {liveTrackingStatus === 'error' && (
        <CAlert color="danger">Could not load live buses. Check the API connection.</CAlert>
      )}
      {liveTrackingStatus === 'loaded' && buses.length === 0 && (
        <CAlert color="secondary">
          No trips are running right now. Buses appear here once a conductor starts a trip.
        </CAlert>
      )}
      {mapMarkers.length > 0 && (
        <CCard className="mb-3">
          <CCardBody>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <strong>Live Fleet Map</strong>
              {focusedBusId && (
                <CButton
                  size="sm"
                  color="secondary"
                  variant="outline"
                  onClick={() => setFocusedBusId(null)}
                >
                  Show all buses
                </CButton>
              )}
            </div>
            <LiveLocationMap markers={mapMarkers} focusedId={focusedBusId} height={320} />
          </CCardBody>
        </CCard>
      )}
      <CRow className="g-3">
        <CCol md={4} xl={3}>
          <CCard className="tracking-summary">
            <CCardBody>
              <small>RUNNING TRIPS</small>
              <div>
                {buses.length} <span>buses</span>
              </div>
              <small>{reporting} reporting a recent location</small>
            </CCardBody>
          </CCard>
        </CCol>
        <CCol md={8} xl={9}>
          <CRow className="g-3">
            {buses.map((bus) => {
              const signal = SIGNAL[bus.signal] || SIGNAL.UNAVAILABLE
              const markerId = `${bus.number}-${bus.departureTime}`
              const isFocused = focusedBusId === markerId
              return (
                <CCol xl={6} key={markerId}>
                  <CCard className={`tracking-card${isFocused ? ' border-primary' : ''}`}>
                    <CCardBody>
                      <div className="d-flex justify-content-between">
                        <strong>🚌 Bus {bus.number}</strong>
                        <CBadge color={statusColor(bus.status)}>{bus.status}</CBadge>
                      </div>
                      <div className="small text-body-secondary mt-1">
                        {bus.name} · {bus.routeLabel || bus.route}
                      </div>
                      <div className="tracking-facts mt-2">
                        <span>
                          📡 <CBadge color={signal.color}>{signal.label}</CBadge>
                        </span>
                        <span>
                          🕒 {bus.departureTime}–{bus.arrivalTime}
                        </span>
                        <span>💨 {bus.speed != null ? `${bus.speed} km/h` : '—'}</span>
                        <span>💺 {bus.crowd || '—'}</span>
                      </div>
                      {bus.latitude != null ? (
                        <div className="mt-2 small d-flex flex-wrap justify-content-between align-items-end gap-2">
                          <div>
                            📍{' '}
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${bus.latitude}&mlon=${bus.longitude}#map=15/${bus.latitude}/${bus.longitude}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {Number(bus.latitude).toFixed(5)}, {Number(bus.longitude).toFixed(5)}
                            </a>
                            <div className="text-body-secondary">
                              Updated {new Date(bus.updated).toLocaleTimeString()}
                            </div>
                          </div>
                          <CButton
                            size="sm"
                            color="primary"
                            variant={isFocused ? undefined : 'outline'}
                            onClick={() => setFocusedBusId(isFocused ? null : markerId)}
                          >
                            {isFocused ? 'Focused' : 'Focus on map'}
                          </CButton>
                        </div>
                      ) : (
                        <div className="mt-2 small text-body-secondary">
                          The conductor has not shared a location yet.
                        </div>
                      )}
                    </CCardBody>
                  </CCard>
                </CCol>
              )
            })}
          </CRow>
        </CCol>
      </CRow>
    </>
  )
}

export default LiveTracking
