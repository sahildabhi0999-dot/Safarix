/**
 * Application Routes Configuration
 *
 * Defines all protected routes in the application using React lazy loading
 * for code splitting and performance optimization.
 *
 * Each route object contains:
 * - path: URL path for the route
 * - name: Human-readable name for breadcrumbs
 * - element: Lazy-loaded React component
 * - exact: (optional) Requires exact path match
 *
 * @module routes
 */

import React from 'react'

// Components

//Forms


// Icons


// Safarix administration pages
const SafarixDashboard = React.lazy(() => import('./pages/Dashboard'))
const Users = React.lazy(() => import('./pages/Users'))
const Buses = React.lazy(() => import('./pages/Buses'))
const RoutesPage = React.lazy(() => import('./pages/Routes'))
const Schedules = React.lazy(() => import('./pages/Schedules'))
const Staff = React.lazy(() => import('./pages/Staff'))
const Bookings = React.lazy(() => import('./pages/Bookings'))
const Payments = React.lazy(() => import('./pages/Payments'))
const GroupReservations = React.lazy(() => import('./pages/GroupReservations'))
const LiveTracking = React.lazy(() => import('./pages/LiveTracking'))
const CrowdManagement = React.lazy(() => import('./pages/CrowdManagement'))
const Refunds = React.lazy(() => import('./pages/Refunds'))
const SosAlerts = React.lazy(() => import('./pages/SosAlerts'))
const ContactMessages = React.lazy(() => import('./pages/ContactMessages'))
const Maintenance = React.lazy(() => import('./pages/Maintenance'))
const Reports = React.lazy(() => import('./pages/Reports'))
const Settings = React.lazy(() => import('./pages/Settings'))

/**
 * Array of route configuration objects
 *
 * @type {Array<Object>}
 * @property {string} path - URL path pattern
 * @property {string} name - Display name for breadcrumbs and navigation
 * @property {React.LazyExoticComponent} element - Lazy-loaded component
 * @property {boolean} [exact] - Whether to match path exactly
 *
 * @example
 * // Route renders when URL matches '/dashboard'
 * { path: '/dashboard', name: 'Dashboard', element: Dashboard }
 *
 * @example
 * // Route with exact match required
 * { path: '/components', name: 'Components', element: Cards, exact: true }
 */
export const routes = [
  { path: '/', exact: true, name: 'Home' },
  { path: '/admin/dashboard', name: 'Dashboard', element: SafarixDashboard },
  { path: '/admin/users', name: 'Users', element: Users },
  { path: '/admin/buses', name: 'Buses', element: Buses },
  { path: '/admin/routes', name: 'Routes', element: RoutesPage },
  { path: '/admin/schedules', name: 'Schedules', element: Schedules },
  { path: '/admin/staff', name: 'Staff', element: Staff },
  { path: '/admin/bookings', name: 'Bookings', element: Bookings },
  { path: '/admin/payments', name: 'Payments', element: Payments },
  { path: '/admin/group-reservations', name: 'Group Reservations', element: GroupReservations },
  { path: '/admin/live-tracking', name: 'Live Tracking', element: LiveTracking },
  { path: '/admin/crowd-management', name: 'Crowd Management', element: CrowdManagement },
  { path: '/admin/refunds', name: 'Refunds', element: Refunds },
  { path: '/admin/sos', name: 'SOS Alerts', element: SosAlerts },
  { path: '/admin/contact-messages', name: 'Contact Messages', element: ContactMessages },
  { path: '/admin/maintenance', name: 'Maintenance', element: Maintenance },
  { path: '/admin/reports', name: 'Reports & Analytics', element: Reports },
  { path: '/admin/settings', name: 'Settings', element: Settings },
  { path: '/dashboard', name: 'Dashboard', element: SafarixDashboard },
]

export default routes
