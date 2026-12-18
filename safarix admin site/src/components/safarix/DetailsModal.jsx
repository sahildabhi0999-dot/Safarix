import React from 'react'
import {
  CBadge,
  CButton,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
} from '@coreui/react'
import { useSafarix } from '../../context/SafarixContext'
import { pretty, statusColor } from '../../data/safarixConfig'

const DetailsModal = ({ record, config, entity, onClose }) => {
  const { t } = useSafarix()

  return (
    <CModal visible={!!record} onClose={onClose} size="lg">
      <CModalHeader>
        <CModalTitle>Record details</CModalTitle>
      </CModalHeader>
      <CModalBody>
        <div className="detail-grid">
          {config.columns.map((key, index) => (
            <div key={key}>
              <small>{t(config.labels[index])}</small>
              <strong>
                {key === 'status' ? (
                  <CBadge color={statusColor(record?.[key])}>{record?.[key]}</CBadge>
                ) : (
                  pretty(record?.[key])
                )}
              </strong>
            </div>
          ))}
        </div>
        {entity === 'bookings' && (
          <div className="ticket-preview mt-4">
            <div>
              <strong>SAFARIX E-TICKET</strong>
              <span>{record?.number}</span>
              <span>{record?.ticketReference ? `Ticket ${record.ticketReference}` : 'Ticket not issued'}</span>
              {record?.paymentStatus === 'DEMO' && <span>DEMO PAYMENT — NOT ACTUAL PAYMENT</span>}
            </div>
            <div className="ticket-qr" aria-label="Mock booking QR code">
              ▦
            </div>
          </div>
        )}
        {record?.notes && (
          <div className="mt-3">
            <strong>Notes</strong>
            <p className="mb-0">{record.notes}</p>
          </div>
        )}
      </CModalBody>
      <CModalFooter>
        <CButton color="light" className="border" onClick={onClose}>
          Close
        </CButton>
      </CModalFooter>
    </CModal>
  )
}

export default DetailsModal
