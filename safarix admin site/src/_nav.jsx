import React from 'react'
import CIcon from '@coreui/icons-react'
import {
  cilSpeedometer,
  cilPeople,
  cilBusAlt,
  cilMap,
  cilCalendar,
  cilUser,
  cilCreditCard,
  cilGroup,
  cilLocationPin,
  cilChart,
  cilSettings,
  cilNotes,
  cilWarning,
  cilEnvelopeClosed,
  cilAccountLogout,
} from '@coreui/icons'
import { CNavItem, CNavTitle } from '@coreui/react'

const icon = (name) => <CIcon icon={name} customClassName="nav-icon" />
const _nav = [
  { component: CNavTitle, name: 'SAFARIX OPERATIONS' },
  { component: CNavItem, name: 'Dashboard', to: '/admin/dashboard', icon: icon(cilSpeedometer) },
  { component: CNavItem, name: 'Users', to: '/admin/users', icon: icon(cilPeople) },
  { component: CNavItem, name: 'Buses', to: '/admin/buses', icon: icon(cilBusAlt) },
  { component: CNavItem, name: 'Routes', to: '/admin/routes', icon: icon(cilMap) },
  { component: CNavItem, name: 'Schedules', to: '/admin/schedules', icon: icon(cilCalendar) },
  { component: CNavItem, name: 'Staff', to: '/admin/staff', icon: icon(cilUser) },
  { component: CNavItem, name: 'Bookings', to: '/admin/bookings', icon: icon(cilNotes) },
  { component: CNavItem, name: 'Payments', to: '/admin/payments', icon: icon(cilCreditCard) },
  {
    component: CNavItem,
    name: 'Group Reservations',
    to: '/admin/group-reservations',
    icon: icon(cilGroup),
  },
  {
    component: CNavItem,
    name: 'Live Tracking',
    to: '/admin/live-tracking',
    icon: icon(cilLocationPin),
  },
  {
    component: CNavItem,
    name: 'Crowd Management',
    to: '/admin/crowd-management',
    icon: icon(cilPeople),
  },
  { component: CNavItem, name: 'Refunds', to: '/admin/refunds', icon: icon(cilCreditCard) },
  { component: CNavItem, name: 'SOS Alerts', to: '/admin/sos', icon: icon(cilWarning) },
  { component: CNavItem, name: 'Contact Messages', to: '/admin/contact-messages', icon: icon(cilEnvelopeClosed) },
  { component: CNavItem, name: 'Maintenance', to: '/admin/maintenance', icon: icon(cilSettings) },
  { component: CNavItem, name: 'Reports & Analytics', to: '/admin/reports', icon: icon(cilChart) },
  { component: CNavItem, name: 'Settings', to: '/admin/settings', icon: icon(cilSettings) },
  { component: CNavItem, name: 'Logout', action: 'logout', icon: icon(cilAccountLogout) },
]
export default _nav
