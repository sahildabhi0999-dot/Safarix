import { useSafarix } from '../context/SafarixContext'
import { pageNames } from '../data/safarixConfig'
import { deleteAdminRecord, saveAdminRecord, updateAdminRecord } from '../utils/adminApi'

const storageKeyFor = (entity) => (entity === 'group-reservations' ? 'groups' : entity)
const CONNECTED_ENTITIES = ['buses', 'routes', 'schedules', 'users', 'staff', 'maintenance', 'bookings', 'payments', 'group-reservations']
const EDITABLE_ENTITIES = ['buses', 'routes', 'schedules', 'staff', 'maintenance']

const useSafarixRecords = (entity) => {
  const { updateRows, notify } = useSafarix()
  const storageKey = storageKeyFor(entity)

  const save = async (draft, previous) => {
    if (EDITABLE_ENTITIES.includes(entity)) {
      try {
        const row = await saveAdminRecord(entity, draft, previous)
        const previousId = previous ? String(previous.id || previous._id) : null
        const savedId = String(row.id || row._id)
        const createdNewRow = !previous || (previousId && savedId && previousId !== savedId)
        updateRows(storageKey, (rows) => {
          if (createdNewRow) return [row, ...rows]
          return rows.map((item) =>
            String(item.id || item._id) === previousId ? row : item,
          )
        })
        notify(
          `${pageNames[entity] || entity} ${
            !previous ? 'added' : createdNewRow ? 'rescheduled as a new trip' : 'updated'
          } successfully.`,
        )
        return row
      } catch (error) {
        notify(error.message || `Could not save ${entity}.`, 'danger')
        throw error
      }
    }

    notify(`Changes to ${pageNames[entity] || entity} are not supported by the backend.` , 'warning')
    throw new Error(`Editing ${pageNames[entity] || entity} is not supported.`)
  }

  const changeStatus = async (record, nextStatus) => {
    const updatedStatus = nextStatus || (record.status === 'Inactive' ? 'Active' : 'Inactive')
    if (CONNECTED_ENTITIES.includes(entity)) {
      try {
        const row = await updateAdminRecord(entity, record, { status: updatedStatus })
        updateRows(storageKey, (rows) =>
          rows.map((item) => String(item.id || item._id) === String(record.id || record._id) ? { ...item, ...row } : item),
        )
        notify('Status updated successfully.')
        return row
      } catch (error) {
        notify(error.message || `Could not update ${entity} status.`, 'danger')
        throw error
      }
    }

    notify(`Status changes to ${pageNames[entity] || entity} are not supported by the backend.`, 'warning')
    throw new Error(`Status changes to ${pageNames[entity] || entity} are not supported.`)
  }

  const remove = async (record) => {
    if (!['buses', 'routes', 'schedules'].includes(entity)) return
    try {
      await deleteAdminRecord(entity, record)
      updateRows(storageKey, (rows) => rows.filter((item) => String(item.id || item._id) !== String(record.id || record._id)))
      notify(`${pageNames[entity] || entity} deleted successfully.`)
    } catch (error) {
      notify(error.message || `Could not delete ${entity}.`, 'danger')
      throw error
    }
  }

  return { save, changeStatus, remove }
}

export default useSafarixRecords
