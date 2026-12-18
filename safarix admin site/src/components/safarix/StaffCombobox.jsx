import React, { useState } from 'react'
import { CFormInput } from '@coreui/react'

const StaffCombobox = ({
  fieldKey,
  value,
  options,
  invalid,
  onChangeText,
  onSelectOption,
}) => {
  const [open, setOpen] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const query = String(value || '').trim().toLowerCase()
  const visibleOptions = filtering && query
    ? options.filter((person) =>
        [person.employeeId, person.name, person.bus]
          .filter(Boolean)
          .some((text) => String(text).toLowerCase().includes(query)),
      )
    : options

  const pickOption = (person) => {
    onSelectOption(person)
    setFiltering(false)
    setOpen(false)
    setActiveIndex(-1)
  }

  return (
    <div className="position-relative">
      <div className="position-relative">
        <CFormInput
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-label={fieldKey}
          placeholder={`Type or select ${fieldKey}…`}
          className="pe-5"
          value={value}
          invalid={invalid}
          onFocus={() => {
            setFiltering(false)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onClick={() => {
            setFiltering(false)
            setOpen(true)
          }}
          onBlur={() => {
            setOpen(false)
            setFiltering(false)
            setActiveIndex(-1)
          }}
          onChange={(event) => {
            onChangeText(event.target.value)
            setFiltering(true)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false)
              setActiveIndex(-1)
            } else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setOpen(true)
              setActiveIndex((prev) => (visibleOptions.length ? Math.min(prev + 1, visibleOptions.length - 1) : -1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActiveIndex((prev) => Math.max(prev - 1, 0))
            } else if (event.key === 'Enter' && open && activeIndex >= 0 && visibleOptions[activeIndex]) {
              event.preventDefault()
              pickOption(visibleOptions[activeIndex])
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Toggle ${fieldKey} suggestions`}
          onMouseDown={(event) => {
            event.preventDefault()
            setFiltering(false)
            setOpen((prev) => !prev)
          }}
          className="btn btn-link position-absolute top-50 end-0 translate-middle-y text-decoration-none text-body-secondary px-3 py-1"
        >
          ▾
        </button>
      </div>
      {open && (
        <div
          role="listbox"
          className="position-absolute start-0 end-0 mt-1 bg-white border rounded shadow-sm py-1"
          style={{ zIndex: 1065, maxHeight: '210px', overflowY: 'auto' }}
        >
          {visibleOptions.length ? (
            visibleOptions.map((person, index) => {
              const personId = String(person.id || person._id)
              const isActive = index === activeIndex
              return (
                <button
                  key={personId}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    pickOption(person)
                  }}
                  className={`w-100 border-0 text-start px-3 py-2 d-flex align-items-center justify-content-between gap-2 small ${
                    isActive ? 'bg-primary text-white' : 'bg-transparent text-body'
                  }`}
                >
                  <span>
                    {person.employeeId ? <strong>{person.employeeId}</strong> : null}
                    {person.employeeId ? ' — ' : ''}
                    {person.name}
                  </span>
                  {person.bus && (
                    <span className={`badge ${isActive ? 'bg-light text-dark' : 'bg-light text-secondary border'}`}>
                      {person.bus}
                    </span>
                  )}
                </button>
              )
            })
          ) : (
            <div className="px-3 py-2 small text-body-secondary">
              No matching {fieldKey} found in database.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default StaffCombobox
