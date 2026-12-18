import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CAlert,
  CBadge,
  CButton,
  CCard,
  CCardBody,
  CCardHeader,
  CCol,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
  CProgress,
  CRow,
} from '@coreui/react'
import DataTable from '../components/safarix/DataTable'
import EntityForm from '../components/safarix/EntityForm'
import SectionTitle from '../components/safarix/SectionTitle'
import { useSafarix } from '../context/SafarixContext'
import { entityConfigs, entitySchemas, pageTitles, statusColor } from '../data/safarixConfig'
import useSafarixRecords from '../hooks/useSafarixRecords'
import exportSafarixReport from '../utils/exportSafarixReport'

const Routes = () => {
  const { data, liveTracking: tracking, recordStatus } = useSafarix()
  const { save, changeStatus, remove } = useSafarixRecords('routes')
  const routeRows = data.routes || []
  const [selectedCode, setSelectedCode] = useState(routeRows[0]?.code)
  const [dialog, setDialog] = useState(null)
  const selectedRoute = routeRows.find((route) => route.code === selectedCode) || routeRows[0]
  const routeConfig = { ...entityConfigs.routes, rows: routeRows }
  const routeBuses = tracking.filter((bus) => bus.route === selectedRoute?.name)
  const primaryBus = routeBuses[0]
  const currentStopIndex = selectedRoute?.stops.indexOf(primaryBus?.location) ?? -1
  const nextStopIndex = selectedRoute?.stops.indexOf(primaryBus?.next) ?? -1
  const saveRoute = async (draft) => {
    try {
      await save(
      {
        ...draft,
        stops: String(draft.stops || '')
          .split(',')
          .map((stop) => stop.trim())
          .filter(Boolean),
      },
      dialog.record,
      )
      setDialog(null)
    } catch {
      // Keep the editor open when the backend rejects the route.
    }
  }
  const exportRoutes = () =>
    exportSafarixReport({
      title: routeConfig.title,
      columns: routeConfig.columns.map((key, index) => ({ key, label: routeConfig.labels[index] })),
      rows: routeRows,
    })

  return (
    <>
      <SectionTitle
        title={pageTitles.routes}
        subtitle="Service corridors, stops and route-specific live bus activity."
        onCreate={() => setDialog({ mode: 'create' })}
        onExport={exportRoutes}
      />
      {recordStatus.routes === 'loading' && <CAlert color="info">Loading routes from the local backend…</CAlert>}
      {recordStatus.routes === 'error' && <CAlert color="danger">Could not load routes from the backend. Refresh or check the API connection.</CAlert>}
      <CRow className="g-3">
        <CCol xl={5}>
          <CCard className="chart-card">
            <CCardHeader>🧭 Service routes</CCardHeader>
            <CCardBody className="route-list">
              {routeRows.map((route) => (
                <button
                  key={route.code}
                  onClick={() => setSelectedCode(route.code)}
                  className={`route-option ${selectedRoute?.code === route.code ? 'selected' : ''}`}
                >
                  <span className="route-code">{route.code}</span>
                  <span>
                    <strong>{route.name}</strong>
                    <small>
                      {route.distance} · {route.duration} · {route.stops.length} stops
                    </small>
                  </span>
                  <CBadge color={statusColor(route.status)}>{route.status}</CBadge>
                </button>
              ))}
            </CCardBody>
          </CCard>
          <CCard className="chart-card mt-3">
            <CCardBody>
              <DataTable
                config={routeConfig}
                entity="routes"
                onEdit={(record) => setDialog({ mode: 'edit', record })}
                onStatus={(record, nextStatus) => setDialog({ mode: 'status', record, nextStatus })}
                onDelete={(record) => setDialog({ mode: 'delete', record })}
              />
            </CCardBody>
          </CCard>
        </CCol>
        <CCol xl={7}>
          <CCard className="chart-card h-100">
            <CCardHeader>
              🗺️ {selectedRoute?.name}
              <span className="float-end text-body-secondary small">
                {selectedRoute?.distance} · {selectedRoute?.duration}
              </span>
            </CCardHeader>
            <CCardBody>
              <div className="stop-path">
                {selectedRoute?.stops.map((stop, index) => {
                  const isCurrent = index === currentStopIndex
                  const isNext = index === nextStopIndex
                  return (
                    <div
                      className={`stop ${index < currentStopIndex ? 'passed' : ''} ${isCurrent ? 'current' : ''} ${isNext ? 'next' : ''}`}
                      key={selectedRoute.code + '-' + stop}
                    >
                      <i />
                      <div>
                        <strong>{stop}</strong>
                        {isCurrent && (
                          <CBadge color="primary" className="ms-2">
                            Current location
                          </CBadge>
                        )}
                        {isNext && (
                          <CBadge color="info" className="ms-2">
                            Next stop
                          </CBadge>
                        )}
                        <small>
                          {index === 0
                            ? 'Departure'
                            : index === selectedRoute.stops.length - 1
                              ? 'Destination'
                              : isCurrent
                                ? 'Current location'
                                : isNext
                                  ? `Signal ${primaryBus?.signal ? primaryBus.signal.replace('_', ' ').toLowerCase() : '—'}`
                                  : 'Waypoint'}
                        </small>
                      </div>
                    </div>
                  )
                })}
              </div>
              {routeBuses.length ? (
                routeBuses.map((bus) => (
                  <div className="route-bus mb-3" key={`${bus.number}-${bus.departureTime}`}>
                    <div>
                      <strong>🚌 Bus {bus.number}</strong>
                      <span>
                        {bus.name} · {bus.departureTime}–{bus.arrivalTime}
                      </span>
                    </div>
                    <CBadge color={statusColor(bus.status)}>{bus.status}</CBadge>
                    <CRow className="g-2 mt-3">
                      <CCol xs={6}>
                        <div className="route-stat">
                          📍 Last location
                          <strong>
                            {bus.latitude != null ? `${Number(bus.latitude).toFixed(4)}, ${Number(bus.longitude).toFixed(4)}` : 'Not reported'}
                          </strong>
                        </div>
                      </CCol>
                      <CCol xs={6}>
                        <div className="route-stat">
                          📡 Signal<strong>{String(bus.signal || '').replace('_', ' ').toLowerCase() || '—'}</strong>
                        </div>
                      </CCol>
                      <CCol xs={6}>
                        <div className="route-stat">
                          💨 Speed<strong>{bus.speed != null ? `${bus.speed} km/h` : '—'}</strong>
                        </div>
                      </CCol>
                      <CCol xs={6}>
                        <div className="route-stat">
                          💺 Crowd<strong>{bus.crowd || '—'}</strong>
                        </div>
                      </CCol>
                    </CRow>
                    <div className="small text-body-secondary mt-3">
                      {bus.updated ? `Updated ${new Date(bus.updated).toLocaleTimeString()}` : 'No GPS report yet'}
                    </div>
                  </div>
                ))
              ) : (
                <CAlert color="info">No active buses are reporting on this route right now.</CAlert>
              )}
              <Link className="btn btn-light border" to="/admin/live-tracking">
                Open system-wide live tracking
              </Link>
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>
      <CModal
        visible={dialog?.mode === 'create' || dialog?.mode === 'edit'}
        onClose={() => setDialog(null)}
        size="lg"
      >
        <CModalHeader>
          <CModalTitle>{dialog?.mode === 'edit' ? 'Edit' : 'Add'} route</CModalTitle>
        </CModalHeader>
        <EntityForm
          key={'route-' + dialog?.mode}
          schema={entitySchemas.routes}
          record={
            dialog?.record ? { ...dialog.record, stops: dialog.record.stops.join(', ') } : null
          }
          onCancel={() => setDialog(null)}
          onSave={saveRoute}
        />
      </CModal>
      <CModal visible={dialog?.mode === 'status'} onClose={() => setDialog(null)}>
        <CModalHeader>
          <CModalTitle>Deactivate route?</CModalTitle>
        </CModalHeader>
        <CModalBody>Change route status for {dialog?.record?.name}?</CModalBody>
        <CModalFooter>
          <CButton color="light" onClick={() => setDialog(null)}>
            Cancel
          </CButton>
          <CButton
            color="primary"
            onClick={() => {
              changeStatus(dialog.record, dialog.nextStatus).then(() => setDialog(null)).catch(() => {})
            }}
          >
            Confirm
          </CButton>
        </CModalFooter>
      </CModal>
      <CModal visible={dialog?.mode === 'delete'} onClose={() => setDialog(null)}>
        <CModalHeader><CModalTitle>Delete route?</CModalTitle></CModalHeader>
        <CModalBody>This route can be deleted only when no schedules reference it.</CModalBody>
        <CModalFooter>
          <CButton color="light" onClick={() => setDialog(null)}>Cancel</CButton>
          <CButton color="danger" onClick={() => remove(dialog.record).then(() => setDialog(null)).catch(() => {})}>Delete route</CButton>
        </CModalFooter>
      </CModal>
    </>
  )
}

export default Routes
