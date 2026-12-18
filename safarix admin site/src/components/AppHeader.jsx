import React, { useEffect, useRef } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import {
  CBadge,
  CContainer,
  CDropdown,
  CDropdownHeader,
  CDropdownItem,
  CDropdownMenu,
  CDropdownToggle,
  CHeader,
  CHeaderNav,
  CHeaderToggler,
  useColorModes,
} from '@coreui/react'
import CIcon from '@coreui/icons-react'
import {
  cilBell,
  cilBusAlt,
  cilContrast,
  cilEnvelopeOpen,
  cilList,
  cilMenu,
  cilMoon,
  cilSun,
} from '@coreui/icons'
import { AppHeaderDropdown } from './header/index'
import { useSafarix } from '../context/SafarixContext'

const HeaderPanel = ({ icon, label, count, onOpen, children }) => (
  <CDropdown variant="nav-item" placement="bottom-end" onShow={onOpen}>
    <CDropdownToggle caret={false} aria-label={label} className="header-icon-toggle">
      <CIcon icon={icon} size="lg" />
      {count > 0 && (
        <CBadge color="danger" shape="rounded-pill" className="header-count">
          {count}
        </CBadge>
      )}
    </CDropdownToggle>
    <CDropdownMenu className="header-panel" placement="bottom-end">
      <CDropdownHeader>{label}</CDropdownHeader>
      {children}
    </CDropdownMenu>
  </CDropdown>
)
const AppHeader = () => {
  const headerRef = useRef()
  const { colorMode, setColorMode } = useColorModes('coreui-free-react-admin-template-theme')
  const dispatch = useDispatch()
  const sidebarShow = useSelector((state) => state.sidebarShow)
  const { t, preferences, headerNotifications, markHeaderItemsRead } = useSafarix()
  const visibleItems = (category) =>
    headerNotifications.filter(
      (item) =>
        item.category === category &&
        (!item.preference || preferences.notifications?.[item.preference] !== false),
    )
  const renderItems = (items, category) =>
    items.length ? (
      items.map((item) => (
        <CDropdownItem
          key={item.id}
          href={`#${item.href}`}
          onClick={() => markHeaderItemsRead(category, [item.id])}
        >
          <strong className={item.read ? 'fw-normal' : undefined}>{item.title}</strong>
          <small className="d-block text-body-secondary">{item.detail}</small>
        </CDropdownItem>
      ))
    ) : (
      <CDropdownItem disabled>No items to review.</CDropdownItem>
    )
  const alertItems = visibleItems('alerts')
  const taskItems = visibleItems('tasks')
  const messageItems = visibleItems('messages')
  const unreadCount = (items) => items.filter((item) => !item.read).length
  useEffect(() => {
    const handleScroll = () =>
      headerRef.current?.classList.toggle('shadow-sm', document.documentElement.scrollTop > 0)
    document.addEventListener('scroll', handleScroll)
    return () => document.removeEventListener('scroll', handleScroll)
  }, [])
  return (
    <CHeader position="sticky" className="mb-4 p-0" ref={headerRef}>
      <CContainer className="border-bottom px-4" fluid>
        <CHeaderToggler
          onClick={() => dispatch({ type: 'set', sidebarShow: !sidebarShow })}
          style={{ marginInlineStart: '-14px' }}
          aria-label="Toggle navigation"
        >
          <CIcon icon={cilMenu} size="lg" />
        </CHeaderToggler>
        <div className="header-branding">
          <strong>
            <CIcon icon={cilBusAlt} className="me-1 text-primary" /> SAFARIX
          </strong>
          <span>{t('Admin Portal')}</span>
        </div>
        <CHeaderNav className="ms-auto">
          <HeaderPanel
            icon={cilBell}
            label={t('Notifications')}
            count={unreadCount(alertItems)}
            onOpen={() =>
              markHeaderItemsRead(
                'alerts',
                alertItems.map((item) => item.id),
              )
            }
          >
            {renderItems(alertItems, 'alerts')}
          </HeaderPanel>
          <HeaderPanel
            icon={cilList}
            label={t('Operations tasks')}
            count={unreadCount(taskItems)}
            onOpen={() =>
              markHeaderItemsRead(
                'tasks',
                taskItems.map((item) => item.id),
              )
            }
          >
            {renderItems(taskItems, 'tasks')}
          </HeaderPanel>
          <HeaderPanel
            icon={cilEnvelopeOpen}
            label={t('Inbox')}
            count={unreadCount(messageItems)}
            onOpen={() =>
              markHeaderItemsRead(
                'messages',
                messageItems.map((item) => item.id),
              )
            }
          >
            {renderItems(messageItems, 'messages')}
          </HeaderPanel>
        </CHeaderNav>
        <CHeaderNav>
          <li className="nav-item py-1">
            <div className="vr h-100 mx-2 text-body text-opacity-75" />
          </li>
          <CDropdown variant="nav-item" placement="bottom-end">
            <CDropdownToggle caret={false} aria-label="Theme">
              <CIcon
                icon={colorMode === 'dark' ? cilMoon : colorMode === 'auto' ? cilContrast : cilSun}
                size="lg"
              />
            </CDropdownToggle>
            <CDropdownMenu>
              <CDropdownItem
                active={colorMode === 'light'}
                as="button"
                onClick={() => setColorMode('light')}
              >
                <CIcon className="me-2" icon={cilSun} />
                Light
              </CDropdownItem>
              <CDropdownItem
                active={colorMode === 'dark'}
                as="button"
                onClick={() => setColorMode('dark')}
              >
                <CIcon className="me-2" icon={cilMoon} />
                Dark
              </CDropdownItem>
              <CDropdownItem
                active={colorMode === 'auto'}
                as="button"
                onClick={() => setColorMode('auto')}
              >
                <CIcon className="me-2" icon={cilContrast} />
                Auto
              </CDropdownItem>
            </CDropdownMenu>
          </CDropdown>
          <li className="nav-item py-1">
            <div className="vr h-100 mx-2 text-body text-opacity-75" />
          </li>
          <AppHeaderDropdown />
        </CHeaderNav>
      </CContainer>
    </CHeader>
  )
}
export default AppHeader
