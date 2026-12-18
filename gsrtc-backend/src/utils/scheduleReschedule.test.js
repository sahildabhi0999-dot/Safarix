import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveScheduleUpdatePlan } from './scheduleReschedule.js';

test('rescheduling a COMPLETED schedule to SCHEDULED creates a new schedule', () => {
  const plan = resolveScheduleUpdatePlan({
    priorStatus: 'COMPLETED',
    requestedStatus: 'SCHEDULED',
    hasBookings: true,
    assignmentChanged: false,
    timingChanged: true,
  });
  assert.deepEqual(plan, { mode: 'RESCHEDULE_NEW', nextStatus: 'SCHEDULED' });
});

test('rescheduling a CANCELLED schedule to DELAYED creates a new schedule even if bus/route changed', () => {
  const plan = resolveScheduleUpdatePlan({
    priorStatus: 'CANCELLED',
    requestedStatus: 'DELAYED',
    hasBookings: true,
    assignmentChanged: true,
    timingChanged: true,
  });
  assert.deepEqual(plan, { mode: 'RESCHEDULE_NEW', nextStatus: 'DELAYED' });
});

test('editing date/time of a COMPLETED schedule with bookings without reopening is rejected', () => {
  const plan = resolveScheduleUpdatePlan({
    priorStatus: 'COMPLETED',
    requestedStatus: 'COMPLETED',
    hasBookings: true,
    assignmentChanged: false,
    timingChanged: true,
  });
  assert.equal(plan.mode, 'REJECT');
  assert.equal(plan.status, 409);
});

test('editing departure/status of an upcoming SCHEDULED trip updates in place', () => {
  const plan = resolveScheduleUpdatePlan({
    priorStatus: 'SCHEDULED',
    requestedStatus: 'DELAYED',
    hasBookings: true,
    assignmentChanged: false,
    timingChanged: true,
  });
  assert.deepEqual(plan, { mode: 'UPDATE_IN_PLACE', nextStatus: 'DELAYED' });
});

test('changing bus/route on an active SCHEDULED trip with bookings is rejected', () => {
  const plan = resolveScheduleUpdatePlan({
    priorStatus: 'SCHEDULED',
    requestedStatus: 'SCHEDULED',
    hasBookings: true,
    assignmentChanged: true,
    timingChanged: false,
  });
  assert.equal(plan.mode, 'REJECT');
  assert.equal(plan.status, 409);
});

