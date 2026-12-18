import React from 'react'
import {
  CAvatar,
  CDropdown,
  CDropdownHeader,
  CDropdownItem,
  CDropdownMenu,
  CDropdownToggle,
} from '@coreui/react'
import { cilSettings, cilUser } from '@coreui/icons'
import CIcon from '@coreui/icons-react'
import { useSafarix } from '../../context/SafarixContext'

const AppHeaderDropdown = () => {
  const { profile } = useSafarix()
  return (
    <CDropdown variant="nav-item">
      <CDropdownToggle placement="bottom-end" className="py-0 pe-0" caret={false}>
        <CAvatar src={profile.avatar} size="md" aria-label={`${profile.name} profile menu`}>
          {!profile.avatar && <CIcon icon={cilUser} />}
        </CAvatar>
      </CDropdownToggle>
      <CDropdownMenu className="pt-0" placement="bottom-end">
        <CDropdownHeader className="bg-body-secondary fw-semibold mb-2">
          {profile.name}
          <small className="d-block fw-normal text-body-secondary">{profile.role}</small>
        </CDropdownHeader>
        <CDropdownItem href="#/admin/settings">
          <CIcon icon={cilUser} className="me-2" />
          Profile
        </CDropdownItem>
        <CDropdownItem href="#/admin/settings">
          <CIcon icon={cilSettings} className="me-2" />
          Settings
        </CDropdownItem>
      </CDropdownMenu>
    </CDropdown>
  )
}

export default AppHeaderDropdown
