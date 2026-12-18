import React, { useState } from 'react'
import {
  CAlert,
  CButton,
  CCol,
  CFormInput,
  CFormSelect,
  CModalBody,
  CModalFooter,
  CRow,
} from '@coreui/react'
import { useSafarix } from '../../context/SafarixContext'
import StaffCombobox from './StaffCombobox'

const EntityForm = ({ schema, record, onCancel, onSave, entity }) => {
  const { data } = useSafarix()
  const [draft, setDraft] = useState(() => ({
    ...Object.fromEntries(schema.map(([key]) => {
      if (entity === 'schedules' && key === 'driver' && !record?.driverId) return [key, '']
      if (entity === 'schedules' && key === 'conductor' && !record?.conductorId) return [key, '']
      return [key, record?.[key] != null ? String(record[key]) : '']
    })),
    ...(entity === 'schedules'
      ? { driverId: record?.driverId || '', conductorId: record?.conductorId || '' }
      : {}),
  }))
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const busTypes = Array.isArray(data.busTypes) ? data.busTypes : []
  const staffPool = (roleName) => {
    const source = roleName === 'Driver'
      ? (data.drivers?.length ? data.drivers : (data.staff || []).filter((person) => person.role === 'Driver'))
      : (data.conductors?.length ? data.conductors : (data.staff || []).filter((person) => person.role === 'Conductor'))
    const currentId = roleName === 'Driver' ? record?.driverId : record?.conductorId
    return source.filter((person) => person.status === 'Active' || (currentId && String(person.id || person._id) === String(currentId)))
  }
  const choices = (key) => {
    if (entity === 'schedules' && ['driver', 'conductor'].includes(key)) return null
    if (entity === 'buses' && key === 'type') {
      const names = busTypes.map((item) => item.typeName).filter(Boolean)
      if (record?.type && !names.includes(record.type)) names.unshift(record.type)
      return names
    }
    if (entity === 'buses' && key === 'seats') {
      const counts = [...new Set(busTypes.map((item) => Number(item.totalSeats)).filter(Number.isFinite))].sort((a, b) => a - b)
      if (record?.seats && !counts.includes(Number(record.seats))) counts.push(Number(record.seats))
      return counts.sort((a, b) => a - b).map((count) => ({ value: String(count), label: `${count} seats` }))
    }
    return key === 'bus'
      ? (data.buses || []).map((bus) => bus.number || bus.busNumber || bus.registration)
      : key === 'route'
        ? (data.routes || []).map((route) => route.name)
        : key === 'driver'
          ? (data.staff || [])
              .filter((person) => person.role === 'Driver' && person.status === 'Active')
              .map((person) => person.name)
          : key === 'conductor'
            ? (data.staff || [])
                .filter((person) => person.role === 'Conductor' && person.status === 'Active')
                .map((person) => person.name)
            : key === 'schedule'
              ? (data.schedules || []).map((item) => item.route + ' · ' + item.departure)
              : key === 'booking'
                ? (data.bookings || []).map((item) => item.number)
                : null
  }

  const matchStaffMember = (key, text) => {
    const clean = String(text || '').trim()
    if (!clean) return null
    const list = staffPool(key === 'driver' ? 'Driver' : 'Conductor')
    return (
      list.find((person) => String(person.employeeId || '').toUpperCase() === clean.toUpperCase()) ||
      list.find((person) => String(person.name || '').trim().toLowerCase() === clean.toLowerCase()) ||
      null
    )
  }

  const updateField = (key, value) => {
    setDraft((previous) => {
      const next = { ...previous, [key]: value }
      if (entity === 'schedules' && ['driver', 'conductor'].includes(key)) {
        const matched = matchStaffMember(key, value)
        next[`${key}Id`] = matched ? String(matched.id || matched._id || '') : ''
      }
      if (entity === 'buses' && busTypes.length) {
        if (key === 'type') {
          const matched = busTypes.find((item) => item.typeName === value)
          if (matched) next.seats = String(matched.totalSeats)
        } else if (key === 'seats') {
          const seatCount = Number(value)
          const currentType = busTypes.find((item) => item.typeName === next.type)
          if (!currentType || Number(currentType.totalSeats) !== seatCount) {
            const matched = busTypes.find((item) => Number(item.totalSeats) === seatCount)
            if (matched) next.type = matched.typeName
          }
        }
      }
      return next
    })
  }

  return (
    <>
      <CModalBody>
        <CRow className="g-3">
          {schema.map(([key, label, type, options], index) => {
            const required = schema[index][4] ?? index < 2
            const apiField = ({ name: 'fullName', phone: 'mobile', bus: 'assignedBusId' })[key] || key
            const values = options || choices(key)
            return (
              <CCol md={schema.length > 6 ? 6 : 12} key={key}>
                <label className="form-label">
                  {label}
                  {index < 2 && <span className="text-danger"> *</span>}
                </label>
                {entity === 'schedules' && ['driver', 'conductor'].includes(key) ? (
                  <StaffCombobox
                    fieldKey={key}
                    value={draft[key]}
                    options={staffPool(key === 'driver' ? 'Driver' : 'Conductor')}
                    invalid={!!fieldErrors[apiField] || (!!error && required && !String(draft[key] ?? '').trim())}
                    onChangeText={(text) => updateField(key, text)}
                    onSelectOption={(matched) =>
                      setDraft((previous) => ({
                        ...previous,
                        [key]: matched ? matched.name : '',
                        [`${key}Id`]: matched ? String(matched.id || matched._id) : '',
                      }))
                    }
                  />
                ) : type === 'select' || values ? (
                  <CFormSelect
                    value={String(draft[key] ?? '')}
                    onChange={(event) => updateField(key, event.target.value)}
                    invalid={!!fieldErrors[apiField] || (!!error && required && !String(draft[key] ?? '').trim())}
                  >
                    <option value="">Select {label.toLowerCase()}</option>
                    {values?.map((option) => {
                      const optionValue = typeof option === 'object' ? option.value : option
                      const optionLabel = typeof option === 'object' ? option.label : option
                      return (
                        <option key={optionValue} value={optionValue}>
                          {optionLabel}
                        </option>
                      )
                    })}
                  </CFormSelect>
                ) : (
                  <CFormInput
                    type={type || 'text'}
                    value={draft[key]}
                    onChange={(event) => updateField(key, event.target.value)}
                    invalid={!!fieldErrors[apiField] || (!!error && required && !String(draft[key] ?? '').trim())}
                  />
                )}
              </CCol>
            )
          })}
        </CRow>
        {error && (
          <CAlert color="danger" className="mt-3 mb-0">
            {error}
          </CAlert>
        )}
      </CModalBody>
      <CModalFooter>
        <CButton color="light" className="border" onClick={onCancel}>
          Cancel
        </CButton>
        <CButton
          color="primary"
          disabled={saving}
          onClick={async () => {
            const missingRequired = schema.some(([key], index) =>
              (schema[index][4] ?? index < 2) && !String(draft[key] ?? '').trim(),
            )
            if (missingRequired) {
              setError('Complete the required fields before saving.')
              return
            }
            setSaving(true)
            setError('')
            setFieldErrors({})
            try {
              await onSave(draft)
            } catch (saveError) {
              const errors = { ...(saveError.errors || {}) }
              if (saveError.field && !errors[saveError.field]) errors[saveError.field] = saveError.message
              setFieldErrors(errors)
              setError(Object.values(errors).join(' ') || saveError.message || 'Could not save this record.')
            } finally {
              setSaving(false)
            }
          }}
        >
          {saving ? 'Saving…' : `${record ? 'Update' : 'Save'} record`}
        </CButton>
      </CModalFooter>
    </>
  )
}

export default EntityForm
