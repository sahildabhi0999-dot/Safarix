import React from 'react'
import { CButton } from '@coreui/react'

const ExportButton = ({ onExport }) => (
  <CButton color="light" className="border" onClick={onExport}>
    Export
  </CButton>
)

export default ExportButton
