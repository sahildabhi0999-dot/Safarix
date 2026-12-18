/**
 * AppSidebar Component
 *
 * Collapsible navigation sidebar with branding, menu items, and toggle controls.
 *
 * Features:
 * - Redux-controlled visibility state
 * - Unfoldable/narrow mode for more screen space
 * - Brand logo with full and narrow variants
 * - Close button for mobile devices
 * - Footer with toggle button
 * - Dark color scheme
 * - Fixed positioning
 *
 * @component
 * @example
 * return (
 *   <AppSidebar />
 * )
 */

import React, { useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'

import {
  CCloseButton,
  CButton,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
  CSidebar,
  CSidebarBrand,
  CSidebarFooter,
  CSidebarHeader,
  CSidebarToggler,
} from '@coreui/react'
import { AppSidebarNav } from './AppSidebarNav'

// sidebar nav config
import navigation from '../_nav'
import { useSafarix } from '../context/SafarixContext'
import { useNavigate } from 'react-router-dom'
import CIcon from '@coreui/icons-react'
import { cilBusAlt } from '@coreui/icons'

/**
 * AppSidebar functional component
 *
 * Manages sidebar state with Redux:
 * - sidebarShow: Controls sidebar visibility
 * - sidebarUnfoldable: Controls narrow/wide mode
 *
 * Renders navigation from _nav.js configuration file.
 * Memoized to prevent unnecessary re-renders.
 *
 * @returns {React.ReactElement} Sidebar with navigation
 */
const AppSidebar = () => {
  const dispatch = useDispatch()
  const unfoldable = useSelector((state) => state.sidebarUnfoldable)
  const sidebarShow = useSelector((state) => state.sidebarShow)
  const { t, logout } = useSafarix()
  const navigate = useNavigate()
  const [logoutConfirmation, setLogoutConfirmation] = useState(false)

  const confirmLogout = () => {
    logout()
    setLogoutConfirmation(false)
    navigate('/authentication/login', { replace: true })
  }

  return (
    <>
      <CSidebar
        className="border-end"
        colorScheme="dark"
        position="fixed"
        unfoldable={unfoldable}
        visible={sidebarShow}
        onVisibleChange={(visible) => {
          dispatch({ type: 'set', sidebarShow: visible })
        }}
      >
        <CSidebarHeader className="border-bottom">
          <CSidebarBrand to="/admin/dashboard" className="safarix-brand">
            <span className="sidebar-brand-full">
              <span className="brand-mark">
                <CIcon icon={cilBusAlt} />
              </span>
              <span>
                <strong>SAFARIX</strong>
                <small>SMART BUS MANAGEMENT</small>
              </span>
            </span>
            <span className="sidebar-brand-narrow brand-mark">
              <CIcon icon={cilBusAlt} />
            </span>
          </CSidebarBrand>
          <CCloseButton
            className="d-lg-none"
            dark
            onClick={() => dispatch({ type: 'set', sidebarShow: false })}
          />
        </CSidebarHeader>
        <AppSidebarNav
          items={navigation.map((item) => ({
            ...item,
            name: t(item.name),
            ...(item.action === 'logout' && {
              onClick: () => setLogoutConfirmation(true),
            }),
          }))}
        />
        <CSidebarFooter className="border-top d-none d-lg-flex">
          <CSidebarToggler
            onClick={() => dispatch({ type: 'set', sidebarUnfoldable: !unfoldable })}
          />
        </CSidebarFooter>
      </CSidebar>
      <CModal visible={logoutConfirmation} onClose={() => setLogoutConfirmation(false)}>
        <CModalHeader>
          <CModalTitle>Confirm logout</CModalTitle>
        </CModalHeader>
        <CModalBody>Are you sure you want to log out?</CModalBody>
        <CModalFooter>
          <CButton color="light" onClick={() => setLogoutConfirmation(false)}>
            Cancel
          </CButton>
          <CButton color="primary" onClick={confirmLogout}>
            Yes, Logout
          </CButton>
        </CModalFooter>
      </CModal>
    </>
  )
}

export default React.memo(AppSidebar)
