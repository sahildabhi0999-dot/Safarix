import React, { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  CAlert,
  CButton,
  CCard,
  CCardBody,
  CCol,
  CContainer,
  CForm,
  CFormInput,
  CFormLabel,
  CInputGroup,
  CRow,
} from '@coreui/react'
import CIcon from '@coreui/icons-react'
import { cilBusAlt } from '@coreui/icons'
import { useSafarix } from '../../../context/SafarixContext'

const Login = () => {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const { login, session, authReady } = useSafarix()
  const navigate = useNavigate()
  if (!authReady) return null
  if (session) return <Navigate to="/admin/dashboard" replace />

  const submit = async (event) => {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Enter your email or mobile number and password to continue.')
      return
    }
    const result = await login(username.trim(), password)
    if (!result.success) {
      setError(result.message || 'The username or password is incorrect. Please try again.')
      return
    }
    navigate('/admin/dashboard', { replace: true })
  }

  return (
    <div className="login-screen">
      <CContainer className="login-container">
        <CRow className="login-layout align-items-center justify-content-between g-4">
          <CCol md={6} lg={6} className="login-brand-column">
            <div className="login-brand-block">
              <div className="login-brand">
                <span className="brand-mark">
                  <CIcon icon={cilBusAlt} />
                </span>
                <span>
                  <strong>SAFARIX</strong>
                  <small>SMART BUS MANAGEMENT SYSTEM</small>
                </span>
              </div>
            </div>
          </CCol>
          <CCol sm={10} md={6} lg={5} xl={5} className="mx-auto mx-md-0">
            <CCard className="login-card">
              <CCardBody className="p-4 p-lg-5">
                <div className="eyebrow text-center">ADMIN PORTAL</div>
                <h1 className="h4 text-center mb-1">Welcome Back 👋</h1>
                <p className="text-center text-body-secondary mb-4">
                  Sign in to your admin account.
                </p>
                {error && (
                  <CAlert color="danger" className="small">
                    {error}
                  </CAlert>
                )}
                <CForm onSubmit={submit}>
                  <div className="mb-3">
                    <CFormLabel htmlFor="username">Email or mobile number</CFormLabel>
                    <CFormInput
                      autoFocus
                      id="username"
                      autoComplete="username"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="Enter email or mobile number"
                    />
                  </div>
                  <div className="mb-4">
                    <CFormLabel htmlFor="password">Password</CFormLabel>
                    <CInputGroup>
                      <CFormInput
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Enter password"
                      />
                      <CButton
                        color="light"
                        className="border"
                        type="button"
                        onClick={() => setShowPassword((visible) => !visible)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </CButton>
                    </CInputGroup>
                  </div>
                  <CButton color="primary" type="submit" className="w-100 py-2">
                    Login
                  </CButton>
                </CForm>
              </CCardBody>
            </CCard>
          </CCol>
        </CRow>
      </CContainer>
    </div>
  )
}

export default Login
