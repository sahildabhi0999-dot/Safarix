import React, { useRef, useState } from 'react'
import CIcon from '@coreui/icons-react'
import { cilUser } from '@coreui/icons'
import {
  CAlert,
  CAvatar,
  CButton,
  CCard,
  CCardBody,
  CCardHeader,
  CCol,
  CFormInput,
  CFormSelect,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
  CRow,
} from '@coreui/react'
import SectionTitle from '../components/safarix/SectionTitle'
import { useSafarix } from '../context/SafarixContext'
import { pageTitles } from '../data/safarixConfig'

const Settings = () => {
  const { notify, profile, setProfile, preferences, setPreferences } = useSafarix()
  const photoInput = useRef(null)
  const [photoOptionsOpen, setPhotoOptionsOpen] = useState(false)
  const notificationNames = Object.keys(preferences.notifications || {})
  const changeProfile = (key, value) => setProfile({ ...profile, [key]: value })
  const changeNotification = (name, value) =>
    setPreferences({
      ...preferences,
      notifications: { ...preferences.notifications, [name]: value },
    })

  return (
    <>
      <SectionTitle
        title={pageTitles.settings}
        subtitle="Profile, notification and system preferences for your admin account."
      />
      <CRow className="g-3">
        <CCol xl={7}>
          <CCard className="chart-card mb-3 settings-admin-profile-card">
            <CCardHeader>👤 Admin profile</CCardHeader>
            <CCardBody>
              <div className="settings-admin-profile-content">
                <div className="settings-profile-photo mb-4">
                  <button
                    type="button"
                    className="settings-profile-avatar-trigger"
                    onClick={() => setPhotoOptionsOpen(true)}
                    aria-label="Manage profile photo"
                    title="Manage profile photo"
                  >
                    <CAvatar src={profile.avatar} size="xl" color="secondary">
                      {!profile.avatar && (
                        <CIcon icon={cilUser} className="settings-default-avatar-icon" />
                      )}
                    </CAvatar>
                  </button>
                  <input
                    ref={photoInput}
                    id="profile-photo"
                    className="visually-hidden"
                    type="file"
                    accept="image/*"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(event) => {
                      const input = event.currentTarget
                      const file = input.files?.[0]
                      if (!file) return
                      input.value = ''
                      if (!file.type.startsWith('image/')) {
                        notify('Choose an image file.', 'danger')
                        return
                      }
                      if (file.size > 2 * 1024 * 1024) {
                        notify('Choose an image smaller than 2 MB.', 'danger')
                        return
                      }
                      const reader = new FileReader()
                      reader.onload = () => {
                        setProfile((current) => ({ ...current, avatar: reader.result }))
                        notify('Profile photo updated.')
                      }
                      reader.onerror = () =>
                        notify('The selected image could not be read.', 'danger')
                      reader.readAsDataURL(file)
                    }}
                  />
                </div>
                <CRow className="g-3 settings-admin-profile-fields">
                  {['name', 'email', 'phone', 'role'].map((key) => (
                    <CCol md={6} key={key}>
                      <label className="form-label small text-body-secondary">
                        {key[0].toUpperCase() + key.slice(1)}
                      </label>
                      <CFormInput
                        value={profile[key] || ''}
                        onChange={(event) => changeProfile(key, event.target.value)}
                      />
                    </CCol>
                  ))}
                </CRow>
                <CButton
                  color="primary"
                  className="settings-admin-profile-save mt-3"
                  onClick={() => notify('Profile changes saved.')}
                >
                  Save profile
                </CButton>
              </div>
            </CCardBody>
          </CCard>
          <CCard className="chart-card">
            <CCardHeader>🔐 Security</CCardHeader>
            <CCardBody>
              <div className="small text-body-secondary">
                Keep your sign-in details private to help protect your account.
              </div>
            </CCardBody>
          </CCard>
        </CCol>
        <CCol xl={5}>
          <CCard className="chart-card mb-3">
            <CCardHeader>🔔 Notifications</CCardHeader>
            <CCardBody className="settings-switches">
              {notificationNames.map((name) => (
                <label key={name}>
                  <span>{name}</span>
                  <input
                    type="checkbox"
                    checked={!!preferences.notifications[name]}
                    onChange={(event) => changeNotification(name, event.target.checked)}
                  />
                </label>
              ))}
            </CCardBody>
          </CCard>
          <CCard className="chart-card">
            <CCardHeader>⚙️ General preferences</CCardHeader>
            <CCardBody>
              <label className="form-label small text-body-secondary">Language</label>
              <CFormSelect
                className="mb-3"
                value={preferences.language || 'English'}
                onChange={(event) =>
                  setPreferences({ ...preferences, language: event.target.value })
                }
              >
                <option>English</option>
                <option>ગુજરાતી</option>
                <option>हिन्दी</option>
              </CFormSelect>
              <CAlert color="info" className="mb-0 small">
                SAFARIX · Smart Bus Management System · Admin portal
              </CAlert>
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>
      <CModal
        size="sm"
        alignment="center"
        visible={photoOptionsOpen}
        onClose={() => setPhotoOptionsOpen(false)}
        aria-labelledby="profile-photo-options-title"
      >
        <CModalHeader>
          <CModalTitle id="profile-photo-options-title">Profile photo</CModalTitle>
        </CModalHeader>
        <CModalBody className="d-grid gap-2">
          <CButton
            color="primary"
            onClick={() => {
              setPhotoOptionsOpen(false)
              photoInput.current?.click()
            }}
          >
            Choose Photo
          </CButton>
          <CButton
            color="danger"
            variant="outline"
            disabled={!profile.avatar}
            onClick={() => {
              setProfile((current) => {
                const profileWithoutAvatar = { ...current }
                delete profileWithoutAvatar.avatar
                return profileWithoutAvatar
              })
              setPhotoOptionsOpen(false)
              notify('Profile photo removed.')
            }}
          >
            Remove Photo
          </CButton>
        </CModalBody>
        <CModalFooter>
          <CButton color="secondary" variant="ghost" onClick={() => setPhotoOptionsOpen(false)}>
            Cancel
          </CButton>
        </CModalFooter>
      </CModal>
    </>
  )
}

export default Settings
