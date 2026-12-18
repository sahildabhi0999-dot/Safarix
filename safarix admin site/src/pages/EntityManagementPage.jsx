import React, { useEffect, useState } from 'react'
import { CAlert, CButton, CCard, CCardBody, CCardHeader, CFormInput, CFormSelect, CFormTextarea, CModal, CModalBody, CModalFooter, CModalHeader, CModalTitle } from '@coreui/react'
import DataTable from '../components/safarix/DataTable'
import EntityForm from '../components/safarix/EntityForm'
import SectionTitle from '../components/safarix/SectionTitle'
import { useSafarix } from '../context/SafarixContext'
import { entityConfigs, entitySchemas, pageNames } from '../data/safarixConfig'
import useSafarixRecords from '../hooks/useSafarixRecords'
import exportSafarixReport from '../utils/exportSafarixReport'
import apiClient from '../utils/apiClient'

const EntityManagementPage = ({ entity }) => {
  const { data, recordStatus, recordPagination, loadAdminEntity, session, authReady, notify } =
    useSafarix()
  const { save, changeStatus, remove } = useSafarixRecords(entity)
  const [query, setQuery] = useState('')
  const [serverSearch, setServerSearch] = useState('')
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('All status')
  const [dialog, setDialog] = useState(null)
  const [seatLayout, setSeatLayout] = useState(null)
  const [layoutText, setLayoutText] = useState('')
  const [layoutError, setLayoutError] = useState('')
  const [layoutBusy, setLayoutBusy] = useState(false)
  const dataKey = entity === 'group-reservations' ? 'groups' : entity
  const baseConfig = entityConfigs[entity]
  const allRows = data[dataKey] || baseConfig.rows
  const config = { ...baseConfig, rows: allRows }
  const visibleRows = allRows.filter((row) =>
    (statusFilter === 'All status' || Object.values(row).includes(statusFilter)) &&
    Object.values(row).some((value) => String(value ?? '—').toLowerCase().includes(query.toLowerCase())),
  )
  const connected = ['buses', 'routes', 'schedules', 'users', 'bookings', 'payments', 'group-reservations', 'maintenance'].includes(entity)
  const serverPaged = ['users', 'bookings', 'payments', 'group-reservations', 'maintenance'].includes(entity)
  const canEdit = ['buses', 'routes', 'schedules', 'maintenance'].includes(entity)
  const canCreate = canEdit
  const saveCurrent = async (draft) => {
    const bus = entity === 'maintenance' ? (data.buses || []).find((item) => item.number === draft.bus || item.busNumber === draft.bus) : null
    try { await save({ ...draft, ...(bus ? { busId: bus.id || bus._id } : {}) }, dialog.record); setDialog(null) } catch { /* Keep the form open and show the API error toast. */ }
  }
  const openSeatLayout = async (bus) => {
    setLayoutBusy(true)
    setLayoutError('')
    try {
      const response = await apiClient.get(`/admin/buses/${bus.id || bus._id}/seats`)
      setSeatLayout(response.data)
      setLayoutText((response.data.seats || []).map((seat) => [seat.seatNumber, seat.rowIndex, seat.columnIndex, seat.deck, seat.seatCategory].join(',')).join('\n'))
    } catch (error) {
      notify(error.message || 'Could not load the seat layout.', 'danger')
    } finally { setLayoutBusy(false) }
  }
  const saveSeatLayout = async () => {
    if (!seatLayout) return
    const seats = layoutText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const [seatNumber, rowIndex, columnIndex, deck = 'LOWER', seatCategory = 'SEATER'] = line.split(',').map((part) => part.trim())
      return { seatNumber, rowIndex: Number(rowIndex), columnIndex: Number(columnIndex), deck, seatCategory }
    })
    setLayoutBusy(true)
    setLayoutError('')
    try {
      const response = await apiClient.put(`/admin/buses/${seatLayout.busId}/seats`, { seats })
      if (response?.success !== true || Number(response.data?.totalSeats) !== seats.length) {
        throw new Error(
          response?.message || 'The backend did not confirm saving the complete seat layout.',
        )
      }
      notify(`Saved ${response.data.totalSeats} seats for bus type ${seatLayout.busType}.`)
      setSeatLayout(null)
    } catch (error) {
      setLayoutError(error.message || 'Could not save this seat layout.')
    } finally { setLayoutBusy(false) }
  }
  const exportCurrent = () => exportSafarixReport({ title: config.title, columns: config.columns.map((key, index) => ({ key, label: config.labels[index] })), rows: visibleRows, filters: ['Status: ' + statusFilter, 'Search: ' + (query || 'All records')] })
  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(query), 250)
    return () => window.clearTimeout(timer)
  }, [query])
  useEffect(() => {
    if (serverPaged && session && authReady) loadAdminEntity(entity, { page, limit: 100, search: serverSearch }).catch(() => {})
  }, [entity, page, serverSearch, serverPaged, session, authReady])
  useEffect(() => {
    if (entity === 'schedules' && session && authReady) {
      loadAdminEntity('staff', { page: 1, limit: 100, type: 'DRIVER' }).catch(() => {})
      loadAdminEntity('staff', { page: 1, limit: 100, type: 'CONDUCTOR' }).catch(() => {})
    }
  }, [entity, session, authReady])
  const pagination = recordPagination[entity] || { page, limit: 100, total: allRows.length }

  return <>
    <SectionTitle title={config.title} subtitle={config.subtitle} onCreate={canCreate ? () => setDialog({ mode: 'create' }) : undefined} onExport={exportCurrent} />
    {entity === 'buses' && <CAlert color="info">Configure each bus type's seat numbers before creating schedules. A layout is shared by buses of that type and becomes fixed once schedules use it.</CAlert>}
    {entity === 'schedules' && recordStatus[entity] === 'loaded' && !allRows.length && <CAlert color="info">No schedules are configured yet. Configure a bus seat layout, then create a schedule using an active bus and route.</CAlert>}
    {connected && recordStatus[entity] === 'loading' && <CAlert color="info">Loading {pageNames[entity].toLowerCase()} from the local backend…</CAlert>}
    {connected && recordStatus[entity] === 'error' && <CAlert color="danger">Could not load {pageNames[entity].toLowerCase()} from the backend. Refresh or check the API connection.</CAlert>}
    {!connected && <CAlert color="warning">This screen currently uses sample records saved in this browser. A real Admin API is not implemented for {pageNames[entity].toLowerCase()}.</CAlert>}
    {connected && recordStatus[entity] === 'loaded' && entity === 'payments' && <CAlert color="info">DEMO PAYMENT records are simulated and transfer no money. Only Razorpay records marked PAID represent a provider-verified capture. Refund processing is not implemented.</CAlert>}
    {connected && recordStatus[entity] === 'loaded' && entity === 'bookings' && <CAlert color="info">Demo-confirmed bookings are labeled DEMO PAYMENT — NOT ACTUAL PAYMENT. Provider-paid bookings require a verified captured payment. Pending, failed, expired, or review-needed bookings are not eligible for conductor manifests.</CAlert>}
    {connected && recordStatus[entity] === 'loaded' && entity === 'group-reservations' && <CAlert color="info">Only pending requests can be approved or rejected. Bus allocation is not implemented.</CAlert>}
    <CCard className="chart-card">
      <CCardHeader className="table-toolbar">
        <div><strong>{config.title.replace(/^\S+ /, '')}</strong><div className="small text-body-secondary">{visibleRows.length} records · Filtered results</div></div>
        <div className="d-flex gap-2"><CFormInput value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder={'Search ' + pageNames[entity].toLowerCase() + '…'} className="search-input" /><CFormSelect className="filter-select" aria-label="Filter status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All status</option>{[...new Set(allRows.map((row) => row.status).filter(Boolean))].map((value) => <option key={value}>{value}</option>)}</CFormSelect></div>
      </CCardHeader>
      <CCardBody className="p-0"><DataTable config={{ ...config, rows: visibleRows }} entity={entity} query={query} onEdit={canEdit ? (record) => {
        const isReschedule = entity === 'schedules' && ['Completed', 'Cancelled'].includes(record.status)
        setDialog(isReschedule ? { mode: 'reschedule', record: { ...record, status: 'Scheduled' } } : { mode: 'edit', record })
      } : undefined} onStatus={['users', 'group-reservations', 'maintenance'].includes(entity) ? (record, nextStatus) => setDialog({ mode: 'status', record, nextStatus }) : undefined} onDelete={['buses', 'routes', 'schedules'].includes(entity) ? (record) => setDialog({ mode: 'delete', record }) : undefined} /></CCardBody>
      <div className="table-footer d-flex justify-content-between align-items-center"><span>Showing {visibleRows.length} of {serverPaged ? pagination.total : allRows.length} records · {connected ? 'Database records' : 'Changes persist in this browser'}</span>{serverPaged && <span className="d-flex gap-2 align-items-center"><CButton size="sm" color="light" disabled={page <= 1 || recordStatus[entity] === 'loading'} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</CButton><span>Page {page} / {Math.max(1, Math.ceil((pagination.total || 0) / (pagination.limit || 100)))}</span><CButton size="sm" color="light" disabled={page * (pagination.limit || 100) >= pagination.total || recordStatus[entity] === 'loading'} onClick={() => setPage((value) => value + 1)}>Next</CButton></span>}</div>
    </CCard>
    {entity === 'buses' && (data.buses || []).map((bus) => <CButton key={bus.id || bus._id} size="sm" color="light" className="border me-2 mt-2" onClick={() => openSeatLayout(bus)}>Configure seats · {bus.number || bus.busNumber}</CButton>)}
    <CModal visible={canEdit && ['create', 'edit', 'reschedule'].includes(dialog?.mode)} onClose={() => setDialog(null)} size="lg"><CModalHeader><CModalTitle>{dialog?.mode === 'reschedule' ? 'Reschedule' : dialog?.mode === 'edit' ? 'Edit' : 'Add'} {pageNames[entity]?.replace(/s$/, '')}</CModalTitle></CModalHeader>{dialog?.mode === 'reschedule' && <CAlert color="info" className="mx-3 mt-3 mb-0">Rescheduling a completed or cancelled trip creates a new schedule with all seats available while keeping the previous trip&apos;s booking history intact.</CAlert>}<EntityForm key={entity + '-' + dialog?.mode + '-' + (dialog?.record?.id || '')} entity={entity} schema={entitySchemas[entity]} record={dialog?.record} onCancel={() => setDialog(null)} onSave={saveCurrent} /></CModal>
    <CModal visible={dialog?.mode === 'status'} onClose={() => setDialog(null)}><CModalHeader><CModalTitle>Confirm action</CModalTitle></CModalHeader><CModalBody>Change status for {dialog?.record?.name || dialog?.record?.number || dialog?.record?.organization || dialog?.record?.id || 'this record'} to {dialog?.nextStatus}?</CModalBody><CModalFooter><CButton color="light" onClick={() => setDialog(null)}>Cancel</CButton><CButton color="primary" onClick={() => changeStatus(dialog.record, dialog.nextStatus).then(() => setDialog(null)).catch(() => {})}>Confirm</CButton></CModalFooter></CModal>
    <CModal visible={dialog?.mode === 'delete'} onClose={() => setDialog(null)}><CModalHeader><CModalTitle>Delete record?</CModalTitle></CModalHeader><CModalBody>This record can be deleted only if no other database records depend on it.</CModalBody><CModalFooter><CButton color="light" onClick={() => setDialog(null)}>Cancel</CButton><CButton color="danger" onClick={() => remove(dialog.record).then(() => setDialog(null)).catch(() => {})}>Delete</CButton></CModalFooter></CModal>
    <CModal visible={Boolean(seatLayout)} onClose={() => setSeatLayout(null)} size="lg"><CModalHeader><CModalTitle>Configure bus type seat layout</CModalTitle></CModalHeader><CModalBody><p className="small text-body-secondary">Bus {seatLayout?.busNumber} · Type {seatLayout?.busType} · Expected seats: {seatLayout?.totalSeats}. Each line: seat number, row index, column index, deck (LOWER/UPPER), category (SEATER/SLEEP_SINGLE/SLEEP_DOUBLE).</p><CFormTextarea rows={12} value={layoutText} onChange={(event) => setLayoutText(event.target.value)} placeholder={'1A,0,0,LOWER,SEATER\n1B,0,1,LOWER,SEATER'} disabled={layoutBusy} />{layoutError && <CAlert color="danger" className="mt-3 mb-0">{layoutError}</CAlert>}</CModalBody><CModalFooter><CButton color="light" onClick={() => setSeatLayout(null)}>Close</CButton><CButton color="primary" onClick={saveSeatLayout} disabled={layoutBusy}>{layoutBusy ? 'Saving…' : 'Save seat layout'}</CButton></CModalFooter></CModal>
  </>
}
export default EntityManagementPage
