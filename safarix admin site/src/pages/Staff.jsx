import React, { useEffect, useState } from 'react'
import {
  CButton,
  CAlert,
  CCard,
  CCardBody,
  CCardHeader,
  CFormSelect,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
  CFormInput,
} from '@coreui/react'
import DataTable from '../components/safarix/DataTable'
import EntityForm from '../components/safarix/EntityForm'
import SectionTitle from '../components/safarix/SectionTitle'
import { useSafarix } from '../context/SafarixContext'
import { entitySchemas, pageTitles } from '../data/safarixConfig'
import useSafarixRecords from '../hooks/useSafarixRecords'
import exportSafarixReport from '../utils/exportSafarixReport'
import { resetConductorPassword } from '../utils/adminApi'

const Staff = () => {
  const { data, recordStatus, recordPagination, loadAdminEntity, session, authReady } = useSafarix()
  const { save, changeStatus } = useSafarixRecords('staff')
  const [tab, setTab] = useState('Drivers')
  const [query, setQuery] = useState('')
  const [serverSearch, setServerSearch] = useState('')
  const [assignmentFilter, setAssignmentFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetState, setResetState] = useState({ busy: false, error: '', done: false })
  const role = tab === 'Drivers' ? 'Driver' : 'Conductor'
  const staffRows = (data.staff || []).filter((person) => {
    if (person.role !== role) return false
    if (assignmentFilter === 'unassigned') return !person.bus
    if (assignmentFilter === 'assigned') return Boolean(person.bus)
    return true
  })
  const config = {
    rows: staffRows,
    columns:
      role === 'Driver'
        ? ['employeeId', 'name', 'phone', 'bus', 'license', 'experience', 'status']
        : ['employeeId', 'name', 'phone', 'bus', 'status'],
    labels:
      role === 'Driver'
        ? ['Employee ID', 'Name', 'Phone', 'Assigned bus', 'License', 'Experience (years)', 'Status']
        : ['Employee ID', 'Name', 'Phone', 'Assigned bus', 'Status'],
  }
  const formKey = role === 'Driver' ? 'driver' : 'conductor'
  const activeFormKey = role === 'Conductor' && dialog?.mode === 'create' ? 'conductorCreate' : formKey
  useEffect(() => { const timer = window.setTimeout(() => setServerSearch(query), 250); return () => window.clearTimeout(timer) }, [query])
  useEffect(() => {
    if (session && authReady) {
      loadAdminEntity('staff', {
        page,
        limit: 100,
        search: serverSearch,
        type: role === 'Driver' ? 'DRIVER' : 'CONDUCTOR',
        ...(assignmentFilter !== 'all' ? { assigned: assignmentFilter } : {}),
      }).catch(() => {})
    }
  }, [page, role, serverSearch, assignmentFilter, session, authReady])
  const pagination = recordPagination.staff || { total: staffRows.length, page, limit: 100 }
  const saveStaff = async (draft) => {
    const bus = (data.buses || []).find((item) => item.number === draft.bus || item.busNumber === draft.bus)
    await save({ ...draft, role, busId: bus ? bus.id || bus._id : null }, dialog.record)
    setDialog(null)
    if (role === 'Conductor' && !dialog.record) {
      try { await loadAdminEntity('staff', { page, limit: 100, search: serverSearch, type: 'CONDUCTOR' }) }
      catch { /* The save already updated local rows; page status shows refresh failures. */ }
    }
    loadAdminEntity('buses').catch(() => {})
  }
  const exportStaff = () =>
    exportSafarixReport({
      title: 'Staff Report',
      columns: config.columns.map((key, index) => ({ key, label: config.labels[index] })),
      rows: staffRows,
    })

  return (
    <>
      <SectionTitle
        title={pageTitles.staff}
        subtitle="Manage drivers and conductors, crew assignments and license records."
        onCreate={role === 'Driver' ? () => setDialog({ mode: 'create' }) : undefined}
        onExport={exportStaff}
      />
      {recordStatus.staff === 'loading' && <CAlert color="info">Loading drivers and conductors from the local backend…</CAlert>}
      {recordStatus.staff === 'error' && <CAlert color="danger">Could not load staff records from the backend.</CAlert>}
      <div className="mb-3 d-flex gap-2">
        {['Drivers', 'Conductors'].map((item) => (
          <CButton
            key={item}
            color={tab === item ? 'primary' : 'light'}
            className={tab === item ? '' : 'border'}
            onClick={() => { setTab(item); setPage(1) }}
          >
            {item}
          </CButton>
        ))}
      </div>
      <CCard className="chart-card">
        <CCardHeader>
          {tab}
          <CButton
            size="sm"
            color="primary"
            className="float-end"
            onClick={() => setDialog({ mode: 'create' })}
          >
            ＋ Add {role}
          </CButton>
        </CCardHeader>
        <div className="table-toolbar d-flex flex-wrap gap-2">
          <CFormInput className="search-input" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder={`Search ${tab.toLowerCase()}…`} />
          <CFormSelect
            className="filter-select"
            aria-label="Filter bus assignment"
            value={assignmentFilter}
            onChange={(event) => { setAssignmentFilter(event.target.value); setPage(1) }}
          >
            <option value="all">All {tab.toLowerCase()}</option>
            <option value="assigned">Assigned to bus</option>
            <option value="unassigned">Unassigned</option>
          </CFormSelect>
        </div>
        <CCardBody className="p-0">
          <DataTable
            config={config}
            entity="staff"
          onEdit={(record) => setDialog({ mode: 'edit', record })}
            onStatus={(record, nextStatus) => setDialog({ mode: 'status', record, nextStatus })}
            onResetPassword={role === 'Conductor' ? (record) => { setNewPassword(''); setResetState({ busy: false, error: '', done: false }); setDialog({ mode: 'reset', record }) } : undefined}
          />
        </CCardBody>
        <div className="table-footer d-flex justify-content-between align-items-center"><span>{recordStatus.staff === 'loading' ? 'Loading database records…' : `Showing ${staffRows.length} of ${pagination.total} ${tab.toLowerCase()}`}</span><span className="d-flex gap-2 align-items-center"><CButton size="sm" color="light" disabled={page <= 1 || recordStatus.staff === 'loading'} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</CButton><span>Page {page} / {Math.max(1, Math.ceil((pagination.total || 0) / (pagination.limit || 100)))}</span><CButton size="sm" color="light" disabled={page * (pagination.limit || 100) >= pagination.total || recordStatus.staff === 'loading'} onClick={() => setPage((value) => value + 1)}>Next</CButton></span></div>
      </CCard>
      <CModal
        visible={(role === 'Driver' && dialog?.mode === 'create') || (role === 'Conductor' && dialog?.mode === 'create') || dialog?.mode === 'edit'}
        onClose={() => setDialog(null)}
        size="lg"
      >
        <CModalHeader>
          <CModalTitle>
            {dialog?.mode === 'edit' ? 'Edit' : 'Add'} {role}
          </CModalTitle>
        </CModalHeader>
        <EntityForm
          key={role + '-' + dialog?.mode}
          schema={entitySchemas[activeFormKey]}
          record={dialog?.record}
          onCancel={() => setDialog(null)}
          onSave={saveStaff}
        />
      </CModal>
      <CModal visible={dialog?.mode === 'reset'} onClose={() => setDialog(null)}>
        <CModalHeader><CModalTitle>Reset conductor password</CModalTitle></CModalHeader>
        <CModalBody>
          {resetState.done ? <CAlert color="success">Password updated for {dialog?.record?.name}. Share it with them securely.</CAlert> : (
            <>
              <p>Set a new password for {dialog?.record?.name} (minimum 8 characters).</p>
              <CFormInput type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} aria-label="New password" />
              {resetState.error && <CAlert color="danger" className="mt-2 mb-0">{resetState.error}</CAlert>}
            </>
          )}
        </CModalBody>
        <CModalFooter>
          <CButton color="light" onClick={() => setDialog(null)}>{resetState.done ? 'Close' : 'Cancel'}</CButton>
          {!resetState.done && (
            <CButton color="primary" disabled={resetState.busy || newPassword.length < 8} onClick={async () => {
              setResetState({ busy: true, error: '', done: false })
              try { await resetConductorPassword(dialog.record.id, newPassword); setResetState({ busy: false, error: '', done: true }) }
              catch (error) { setResetState({ busy: false, error: error.message || 'Could not reset the password.', done: false }) }
            }}>{resetState.busy ? 'Saving…' : 'Reset password'}</CButton>
          )}
        </CModalFooter>
      </CModal>
      <CModal visible={dialog?.mode === 'status'} onClose={() => setDialog(null)}>
        <CModalHeader>
          <CModalTitle>Confirm status change</CModalTitle>
        </CModalHeader>
        <CModalBody>
          Change {dialog?.record?.name}'s status to {dialog?.nextStatus}?
        </CModalBody>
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
    </>
  )
}

export default Staff
