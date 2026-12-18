import React from 'react'
import { CCard, CCardBody, CProgress } from '@coreui/react'
import { useSafarix } from '../../context/SafarixContext'

const StatCard = ({ item, compact = false }) => {
  const { t } = useSafarix()
  return (
    <CCard className="metric-card h-100">
      <CCardBody>
        <div className="d-flex justify-content-between align-items-start">
          <div>
            <div className="metric-label">{t(item.label)}</div>
            <div className="metric-value">{item.value}</div>
            <div className="metric-change">{item.change}</div>
          </div>
          <div className={`metric-icon ${item.tone}`}>{item.icon}</div>
        </div>
        {compact && (
          <CProgress
            className="mt-3"
            thin
            color={item.tone === 'red' ? 'danger' : item.tone === 'orange' ? 'warning' : 'success'}
            value={72}
          />
        )}
      </CCardBody>
    </CCard>
  )
}

export default StatCard
