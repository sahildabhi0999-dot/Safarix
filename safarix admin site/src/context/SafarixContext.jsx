import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { CAlert, CButton } from '@coreui/react'
import apiClient from '../utils/apiClient'
import { getAdminAlerts, getAdminBusTypes, getAdminLiveBuses, listAdminRecords } from '../utils/adminApi'

const Context = createContext(null)
const READ_ALERTS_KEY = 'safarix-read-alerts'
const emptyProfile = { name: 'Administrator', email: '', phone: '', role: 'Administrator' }
const defaultPreferences = {
  language: 'English',
  notifications: {
    'Booking alerts': true,
    'Payment alerts': true,
    'Bus delay alerts': true,
    'SOS alerts': true,
    'Maintenance alerts': true,
    'Group booking alerts': false,
  },
}
const readReadAlertIds = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(READ_ALERTS_KEY) || '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}
const readPreferences = () => {
  try {
    const stored = JSON.parse(localStorage.getItem('safarix-preferences') || 'null')
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaultPreferences
    return {
      ...defaultPreferences,
      ...stored,
      notifications: {
        ...defaultPreferences.notifications,
        ...(stored.notifications && typeof stored.notifications === 'object' && !Array.isArray(stored.notifications)
          ? stored.notifications
          : {}),
      },
    }
  } catch {
    return defaultPreferences
  }
}
const translations = {
  ગુજરાતી: {
    Dashboard: 'ડેશબોર્ડ',
    Users: 'વપરાશકર્તાઓ',
    Buses: 'બસો',
    Routes: 'રૂટ્સ',
    Schedules: 'સમયપત્રક',
    Staff: 'સ્ટાફ',
    Bookings: 'બુકિંગ',
    Payments: 'ચુકવણીઓ',
    'Group Reservations': 'જૂથ આરક્ષણ',
    'Live Tracking': 'લાઇવ ટ્રેકિંગ',
    'Crowd Management': 'ભીડ વ્યવસ્થાપન',
    Maintenance: 'જાળવણી',
    'Reports & Analytics': 'અહેવાલો અને વિશ્લેષણ',
    Settings: 'સેટિંગ્સ',
    'Admin Portal': 'એડમિન પોર્ટલ',
    'User Management': 'વપરાશકર્તા વ્યવસ્થાપન',
    'Bus Management': 'બસ વ્યવસ્થાપન',
    'Route Management': 'રૂટ વ્યવસ્થાપન',
    'Schedule Management': 'સમયપત્રક વ્યવસ્થાપન',
    'Staff Management': 'સ્ટાફ વ્યવસ્થાપન',
    'Booking Management': 'બુકિંગ વ્યવસ્થાપન',
    'Payment Management': 'ચુકવણી વ્યવસ્થાપન',
    'Safarix Settings': 'સેફેરિક્સ સેટિંગ્સ',
    Export: 'નિકાસ',
    Search: 'શોધો',
    Status: 'સ્થિતિ',
    Name: 'નામ',
    Email: 'ઈમેઇલ',
    Phone: 'ફોન',
    Active: 'સક્રિય',
    Inactive: 'નિષ્ક્રિય',
    'Total Users': 'કુલ વપરાશકર્તાઓ',
    'Total Buses': 'કુલ બસો',
    'Active Buses': 'સક્રિય બસો',
    "Today's Bookings": 'આજના બુકિંગ',
    "Today's Revenue": 'આજની આવક',
    'Active Schedules': 'સક્રિય સમયપત્રક',
    'Delayed Buses': 'વિલંબિત બસો',
    'High Crowd Buses': 'વધુ ભીડવાળી બસો',
    'Daily bookings': 'દૈનિક બુકિંગ',
    'Fleet utilization': 'કાફલાનો ઉપયોગ',
    'Create new': 'નવું બનાવો',
    'Travel date': 'મુસાફરી તારીખ',
    Registration: 'નોંધણી',
    'Total Spent': 'કુલ ખર્ચ',
    Verification: 'ચકાસણી',
    'Registration Date': 'નોંધણી તારીખ',
    Stops: 'સ્ટોપ',
  },
  हिन्दी: {
    Dashboard: 'डैशबोर्ड',
    Users: 'उपयोगकर्ता',
    Buses: 'बसें',
    Routes: 'मार्ग',
    Schedules: 'समय-सारणी',
    Staff: 'कर्मचारी',
    Bookings: 'बुकिंग',
    Payments: 'भुगतान',
    'Group Reservations': 'समूह आरक्षण',
    'Live Tracking': 'लाइव ट्रैकिंग',
    'Crowd Management': 'भीड़ प्रबंधन',
    Maintenance: 'रखरखाव',
    'Reports & Analytics': 'रिपोर्ट और विश्लेषण',
    Settings: 'सेटिंग्स',
    'Admin Portal': 'एडमिन पोर्टल',
    'User Management': 'उपयोगकर्ता प्रबंधन',
    'Bus Management': 'बस प्रबंधन',
    'Route Management': 'मार्ग प्रबंधन',
    'Schedule Management': 'समय-सारणी प्रबंधन',
    'Staff Management': 'कर्मचारी प्रबंधन',
    'Booking Management': 'बुकिंग प्रबंधन',
    'Payment Management': 'भुगतान प्रबंधन',
    'Safarix Settings': 'Safarix सेटिंग्स',
    Export: 'निर्यात',
    Search: 'खोजें',
    Status: 'स्थिति',
    Name: 'नाम',
    Email: 'ईमेल',
    Phone: 'फ़ोन',
    Active: 'सक्रिय',
    Inactive: 'निष्क्रिय',
    'Total Users': 'कुल उपयोगकर्ता',
    'Total Buses': 'कुल बसें',
    'Active Buses': 'सक्रिय बसें',
    "Today's Bookings": 'आज की बुकिंग',
    "Today's Revenue": 'आज की आय',
    'Active Schedules': 'सक्रिय समय-सारणी',
    'Delayed Buses': 'विलंबित बसें',
    'High Crowd Buses': 'अधिक भीड़ वाली बसें',
    'Daily bookings': 'दैनिक बुकिंग',
    'Fleet utilization': 'बेड़े का उपयोग',
    'Create new': 'नया बनाएं',
    'Travel date': 'यात्रा की तारीख',
    Registration: 'पंजीकरण',
    'Total Spent': 'कुल खर्च',
    Verification: 'सत्यापन',
    'Registration Date': 'पंजीकरण तिथि',
    Stops: 'स्टॉप',
  },
}
const initialState = {
  users: [],
  buses: [],
  busTypes: [],
  routes: [],
  schedules: [],
  staff: [],
  drivers: [],
  conductors: [],
  bookings: [],
  payments: [],
  groups: [],
  maintenance: [],
}
const alertPreference = (alert) => (alert.id.startsWith('sos') ? 'SOS alerts' : alert.id === 'delayed' ? 'Bus delay alerts' : alert.id === 'refunds' ? 'Payment alerts' : 'Booking alerts')
const toHeaderNotifications = (alerts, readIds) =>
  alerts.map((alert) => ({
    id: alert.id,
    category: 'alerts',
    preference: alertPreference(alert),
    title: alert.title,
    detail: alert.message,
    href: alert.to,
    read: readIds.includes(alert.id),
  }))
const toLiveBus = (row) => ({
  number: row.busNumber,
  name: row.busName,
  route: row.route,
  routeLabel: row.routeLabel,
  status: row.status === 'DELAYED' ? 'Delayed' : 'Running',
  crowd: row.crowd,
  departureTime: row.departureTime,
  arrivalTime: row.arrivalTime,
  signal: row.locationStatus,
  latitude: row.location?.latitude ?? null,
  longitude: row.location?.longitude ?? null,
  speed: row.location?.speedKmh != null ? Math.round(row.location.speedKmh) : null,
  updated: row.location?.timestamp || null,
})

export const SafarixProvider = ({ children }) => {
  const [data, setData] = useState(initialState)
  const [liveTracking, setLiveTracking] = useState([])
  const [liveTrackingStatus, setLiveTrackingStatus] = useState('loading')
  const [profile, setProfile] = useState(emptyProfile)
  const [preferences, setPreferences] = useState(readPreferences)
  const [toast, setToast] = useState(null)
  useEffect(() => {
    // Older builds cached sample records in the browser; drop them so only database data is shown.
    ;['safarix-demo-state', 'safarix-header-notifications', 'safarix-profile'].forEach((key) => localStorage.removeItem(key))
  }, [])
  const [session, setSession] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const [recordStatus, setRecordStatus] = useState({})
  const [recordPagination, setRecordPagination] = useState({})
  const [headerNotifications, setHeaderNotifications] = useState([])
  useEffect(
    () => localStorage.setItem('safarix-preferences', JSON.stringify(preferences)),
    [preferences],
  )
  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    if (!session) return undefined
    let active = true
    const refresh = () => {
      getAdminLiveBuses()
        .then((response) => {
          if (!active) return
          setLiveTracking((Array.isArray(response?.data) ? response.data : []).map(toLiveBus))
          setLiveTrackingStatus('loaded')
        })
        .catch(() => active && setLiveTrackingStatus('error'))
      getAdminAlerts()
        .then((response) => {
          if (!active) return
          const readIds = readReadAlertIds()
          setHeaderNotifications(toHeaderNotifications(Array.isArray(response?.data) ? response.data : [], readIds))
        })
        .catch(() => {})
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [session])

  const loadAdminEntity = async (entity, options = {}) => {
    const key = entity === 'group-reservations' ? 'groups' : entity
    setRecordStatus((previous) => ({ ...previous, [entity]: 'loading' }))
    try {
      const result = await listAdminRecords(entity, options)
      let extraUpdates = {}
      if (entity === 'buses') {
        const typesResponse = await getAdminBusTypes().catch(() => null)
        if (Array.isArray(typesResponse?.data)) extraUpdates = { busTypes: typesResponse.data }
      } else if (entity === 'staff' && !String(options.search || '').trim() && !options.assigned) {
        if (options.type === 'DRIVER') {
          extraUpdates = { drivers: result.rows }
        } else if (options.type === 'CONDUCTOR') {
          extraUpdates = { conductors: result.rows }
        } else {
          extraUpdates = {
            drivers: result.rows.filter((person) => person.role === 'Driver'),
            conductors: result.rows.filter((person) => person.role === 'Conductor'),
          }
        }
      }
      setData((previous) => ({ ...previous, [key]: result.rows, ...extraUpdates }))
      setRecordPagination((previous) => ({ ...previous, [entity]: result.pagination }))
      setRecordStatus((previous) => ({ ...previous, [entity]: 'loaded' }))
      return result.pagination
    } catch (error) {
      setData((previous) => ({ ...previous, [key]: [] }))
      setRecordStatus((previous) => ({ ...previous, [entity]: 'error' }))
      throw error
    }
  }

  const refreshAdminRecords = async () => {
    const entities = ['buses', 'routes', 'schedules', 'users', 'staff', 'maintenance', 'bookings', 'payments', 'group-reservations']
    setData((previous) => ({ ...previous, buses: [], routes: [], schedules: [], users: [], staff: [], maintenance: [], bookings: [], payments: [], groups: [] }))
    setRecordStatus(Object.fromEntries(entities.map((entity) => [entity, 'loading'])))
    const results = await Promise.allSettled(
      entities.map((entity) => loadAdminEntity(entity).catch((error) => { throw error })),
    )
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        const entity = entities[index]
        const key = entity === 'group-reservations' ? 'groups' : entity
        setData((previous) => ({ ...previous, [key]: [] }))
        setRecordStatus((previous) => ({ ...previous, [entity]: 'error' }))
      }
    })
    return results
  }

  useEffect(() => {
    const token = localStorage.getItem('safarix_token')
    if (!token) {
      localStorage.removeItem('safarix-session')
      setSession(false)
      setAuthReady(true)
      return
    }
    apiClient
      .get('/auth/me')
      .then((response) => {
        if (response?.user?.role !== 'ADMIN') throw new Error('This account is not an administrator.')
        localStorage.setItem('safarix-session', 'admin')
        const me = response.user
        setProfile({ name: me.fullName || (me.email ? me.email.split('@')[0] : 'Administrator'), email: me.email || '', phone: me.mobile || '', role: 'Administrator' })
        setSession(true)
      })
      .catch(() => {
        localStorage.removeItem('safarix-session')
        localStorage.removeItem('safarix_token')
        setSession(false)
      })
      .finally(() => setAuthReady(true))
  }, [])

  useEffect(() => {
    if (session && authReady) refreshAdminRecords()
  }, [session, authReady])

  const api = useMemo(
    () => ({
      data,
      recordStatus,
      recordPagination,
      refreshAdminRecords,
      loadAdminEntity,
      liveTracking,
      liveTrackingStatus,
      headerNotifications,
      markHeaderItemsRead: (category, ids) => {
        const selectedIds = ids ? new Set(ids) : null
        const toMark = headerNotifications.filter((item) => item.category === category && (!selectedIds || selectedIds.has(item.id))).map((item) => item.id)
        localStorage.setItem(READ_ALERTS_KEY, JSON.stringify([...new Set([...readReadAlertIds(), ...toMark])].slice(-200)))
        setHeaderNotifications((current) =>
          current.map((item) =>
            item.category === category && (!selectedIds || selectedIds.has(item.id))
              ? { ...item, read: true }
              : item,
          ),
        )
      },
      setData,
      updateRows: (key, updater) =>
        setData((previous) => ({
          ...previous,
          [key]: typeof updater === 'function' ? updater(previous[key] || []) : updater,
        })),
      profile,
      setProfile,
      preferences,
      setPreferences,
      t: (value) => translations[preferences.language]?.[value] || value,
      notify: (message, color = 'success') => setToast({ message, color }),
      toast,
      setToast,
      session,
      authReady,
      login: async (username, password) => {
        try {
          const res = await apiClient.post('/auth/admin/login', { username, password })
          if (res && res.success && res.token && res.user?.role === 'ADMIN') {
            localStorage.setItem('safarix_token', res.token)
            localStorage.setItem('safarix-session', 'admin')
            setSession(true)
            setAuthReady(true)
            return { success: true }
          }
          return { success: false, message: 'The backend did not return an administrator session.' }
        } catch (err) {
          console.error('[Admin login failed]', err.message)
          return {
            success: false,
            message: err.isNetworkError
              ? 'Cannot reach the backend. Check that the local API is running.'
              : err.message,
          }
        }
      },
      logout: () => {
        localStorage.removeItem('safarix-session')
        localStorage.removeItem('safarix_token')
        setSession(false)
      },
    }),
    [data, liveTracking, liveTrackingStatus, headerNotifications, profile, preferences, toast, session, authReady, recordStatus, recordPagination],
  )
  return <Context.Provider value={api}>{children}</Context.Provider>
}
export const useSafarix = () => {
  const context = useContext(Context)
  if (!context) throw new Error('useSafarix must be used within SafarixProvider')
  return context
}
export const SafarixToast = () => {
  const { toast, setToast } = useSafarix()
  if (!toast) return null
  return (
    <div className="safarix-toast">
      <CAlert
        color={toast.color}
        className="shadow mb-0 d-flex align-items-center justify-content-between"
        role="status"
      >
        {toast.message}
        <CButton
          color="link"
          className="p-0 ms-3"
          onClick={() => setToast(null)}
          aria-label="Dismiss notification"
        >
          ×
        </CButton>
      </CAlert>
    </div>
  )
}
