import React, { useState } from 'react'
import {
  CBadge,
  CButton,
  CTable,
  CTableBody,
  CTableDataCell,
  CTableHead,
  CTableHeaderCell,
  CTableRow,
} from '@coreui/react'
import { useSafarix } from '../../context/SafarixContext'
import DetailsModal from './DetailsModal'
import { pretty, statusColor } from '../../data/safarixConfig'

const DataTable = ({ config, query = '', onEdit, onStatus, onDelete, onResetPassword, entity }) => {
  const [selected, setSelected] = useState(null)
  const { t } = useSafarix()
  const rows = config.rows.filter((row) =>
    Object.values(row).some((value) => pretty(value).toLowerCase().includes(query.toLowerCase())),
  )

  return (
    <>
      <div className="table-responsive">
        <CTable hover align="middle" className="mb-0 saf-table">
          <CTableHead>
            <CTableRow>
              {config.labels.map((label) => (
                <CTableHeaderCell key={label}>{t(label)}</CTableHeaderCell>
              ))}
              <CTableHeaderCell>Actions</CTableHeaderCell>
            </CTableRow>
          </CTableHead>
          <CTableBody>
            {rows.map((row, index) => (
              <CTableRow
                key={
                  row.id ||
                  row.number ||
                  row.code ||
                  row.booking ||
                  row.registration ||
                  row.email ||
                  row.name ||
                  index
                }
                onClick={() => setSelected(row)}
                className="clickable-row"
              >
                {config.columns.map((key) => (
                  <CTableDataCell key={key}>
                    {key === 'status' ||
                    key === 'verified' ||
                    (key === 'crowd' && row[key] !== '—') ? (
                      <CBadge color={statusColor(row[key])}>{row[key]}</CBadge>
                    ) : (
                      pretty(row[key])
                    )}
                  </CTableDataCell>
                ))}
                <CTableDataCell onClick={(event) => event.stopPropagation()}>
                  <CButton
                    color="light"
                    size="sm"
                    className="action-button me-1"
                    onClick={() => setSelected(row)}
                  >
                    View
                  </CButton>
                  {onResetPassword && <CButton color="light" size="sm" className="action-button me-1" onClick={() => onResetPassword(row)}>Reset password</CButton>}
                  {onDelete && <CButton color="danger" variant="outline" size="sm" className="action-button me-1" onClick={() => onDelete(row)}>Delete</CButton>}
                  {onEdit && <CButton
                    color="light"
                    size="sm"
                    className="action-button me-1"
                    onClick={() => onEdit?.(row)}
                  >
                    {entity === 'schedules' && ['Completed', 'Cancelled'].includes(row.status)
                      ? 'Reschedule'
                      : 'Edit'}
                  </CButton>}
                  {onStatus && ['Active', 'Inactive'].includes(row.status) && (
                    <CButton
                      color="light"
                      size="sm"
                      className="action-button me-1"
                      onClick={() =>
                        onStatus?.(row, row.status === 'Inactive' ? 'Active' : 'Inactive')
                      }
                    >
                      {row.status === 'Inactive' ? 'Activate' : 'Deactivate'}
                    </CButton>
                  )}
                  {onStatus && entity === 'group-reservations' && row.status === 'Pending' && (
                    <>
                      <CButton
                        size="sm"
                        color="success"
                        className="action-button me-1"
                        onClick={() => onStatus?.(row, 'Approved')}
                      >
                        Approve
                      </CButton>
                      <CButton
                        size="sm"
                        color="danger"
                        className="action-button me-1"
                        onClick={() => onStatus?.(row, 'Rejected')}
                      >
                        Reject
                      </CButton>
                    </>
                  )}
                  {onStatus && entity === 'maintenance' && row.status !== 'Completed' && (
                    <CButton
                      size="sm"
                      color="light"
                      className="action-button"
                      onClick={() => onStatus?.(row, 'Completed')}
                    >
                      Complete
                    </CButton>
                  )}
                </CTableDataCell>
              </CTableRow>
            ))}
            {!rows.length && (
              <CTableRow>
                <CTableDataCell
                  colSpan={config.labels.length + 1}
                  className="text-center py-5 text-body-secondary"
                >
                  No records match your search.
                </CTableDataCell>
              </CTableRow>
            )}
          </CTableBody>
        </CTable>
      </div>
      <DetailsModal
        record={selected}
        config={config}
        entity={entity}
        onClose={() => setSelected(null)}
      />
    </>
  )
}

export default DataTable
