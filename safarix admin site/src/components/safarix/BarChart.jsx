import React from 'react'
import { CCard, CCardBody, CCardHeader } from '@coreui/react'

const BarChart = ({ title, values, labels, color = 'primary' }) => (
  <CCard className="h-100 chart-card">
    <CCardHeader>
      {title}
      <span className="float-end text-body-secondary small">Last 7 days</span>
    </CCardHeader>
    <CCardBody>
      <div className="bar-chart">
        {values.map((value, index) => (
          <div className="bar-column" key={labels[index] || index}>
            <div className="bar-track">
              <div className={`bar-fill bg-${color}`} style={{ height: String(value) + '%' }} />
            </div>
            <small>{labels[index]}</small>
          </div>
        ))}
      </div>
    </CCardBody>
  </CCard>
)

export default BarChart
