export function resolveScheduleUpdatePlan({
  priorStatus,
  requestedStatus,
  hasBookings,
  assignmentChanged,
  timingChanged,
}) {
  const validStatuses = ['SCHEDULED', 'RUNNING', 'COMPLETED', 'DELAYED', 'CANCELLED'];
  const nextStatus = requestedStatus && validStatuses.includes(requestedStatus)
    ? requestedStatus
    : priorStatus;

  const isFinished = ['COMPLETED', 'CANCELLED'].includes(priorStatus);
  const reopensTrip = ['SCHEDULED', 'DELAYED'].includes(nextStatus);

  if (isFinished && reopensTrip) {
    return { mode: 'RESCHEDULE_NEW', nextStatus };
  }

  if (isFinished && hasBookings && (assignmentChanged || timingChanged)) {
    return {
      mode: 'REJECT',
      status: 409,
      message: 'Completed or cancelled trips cannot be edited in place. Set status to Scheduled to reschedule as a new trip.',
    };
  }

  if (assignmentChanged && hasBookings) {
    return {
      mode: 'REJECT',
      status: 409,
      message: 'Bus or route assignment cannot change after bookings exist.',
    };
  }

  return { mode: 'UPDATE_IN_PLACE', nextStatus };
}

