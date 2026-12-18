import React from 'react'
import { CFooter } from '@coreui/react'

const AppFooter = () => {
  return (
    <CFooter className="px-4">
      <div>
        <strong>SAFARIX</strong>
        <span className="ms-1">&copy; 2026 Smart Bus Management System.</span>
      </div>
      <div className="ms-auto">
        <span>Safarix Admin Portal</span>
      </div>
    </CFooter>
  )
}

export default React.memo(AppFooter)
