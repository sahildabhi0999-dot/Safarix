import React from 'react'
import { CButton } from '@coreui/react'
import { useSafarix } from '../../context/SafarixContext'
import ExportButton from './ExportButton'

const SectionTitle = ({ title, subtitle, onCreate, onExport }) => {
  const { t } = useSafarix()
  const prefix = title.match(/^[^\p{L}\p{N}]*/u)?.[0] || ''
  const key = title
    .slice(prefix.length)
    .trim()
    .replace(/^Safarix /, '')

  return (
    <div className="page-heading mb-4">
      <div>
        <div className="eyebrow">SAFARIX {t('Admin Portal').toUpperCase()}</div>
        <h1>
          {prefix}
          {t(key)}
        </h1>
        <p>{subtitle}</p>
      </div>
      <div className="d-flex gap-2">
        {onExport && <ExportButton onExport={onExport} />}
        {onCreate && (
          <CButton color="primary" onClick={onCreate}>
            ＋ {t('Create new')}
          </CButton>
        )}
      </div>
    </div>
  )
}

export default SectionTitle
