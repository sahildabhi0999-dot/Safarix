import { BusLocation, Schedule, TrackingSession } from '../models/index.js';
import { getAssignedSchedule, getAuthenticatedConductor } from './conductorController.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { createTrackingService, TrackingError } from '../tracking/trackingService.js';

export const trackingService = createTrackingService({
  resolveAssignedSchedule: async ({ conductor, scheduleId }) => getAssignedSchedule(conductor, scheduleId),
  resolveActiveSession: async ({ conductor, schedule }) => TrackingSession.findOne({
    scheduleId: schedule._id,
    busId: schedule.busId._id,
    conductorId: conductor._id,
    status: 'ACTIVE',
  }).sort({ createdAt: -1 }).lean(),
  saveLocation: (location) => BusLocation.create(location),
  listRunningSchedules: () => Schedule.find({ status: 'RUNNING' })
    .populate('busId')
    .populate('routeId')
    .lean(),
  findLatestLocation: (schedule) => BusLocation.findOne({
    scheduleId: schedule._id,
    busId: schedule.busId._id,
  }).sort({ timestamp: -1 }).lean(),
});

export function createTrackingHandlers({ service = trackingService, resolveConductor = getAuthenticatedConductor } = {}) {
  return {
    updateAssignedTripLocation: async (req, res) => {
      try {
        const conductor = await resolveConductor(req);
        if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
        const data = await service.updateLocation({
          conductor,
          scheduleId: req.params.id,
          latitude: req.body?.latitude,
          longitude: req.body?.longitude,
          speedKmh: req.body?.speedKmh,
        });
        return res.status(201).json({ success: true, data });
      } catch (error) {
        if (error instanceof TrackingError) {
          const message = error.status === 400
            ? 'Latitude and longitude must be valid numeric coordinates.'
            : error.status === 404
              ? 'Assigned trip not found.'
              : error.code === 'ACTIVE_TRACKING_SESSION_REQUIRED'
                ? 'An active tracking session is required to share location.'
                : 'An active assigned trip is required to share location.';
          return res.status(error.status).json({ success: false, message, code: error.code });
        }
        return sendInternalServerError(req, res, error, 'tracking.location-update');
      }
    },
    listLocalBusLocations: async (req, res) => {
      try {
        const data = await service.listLocalBusLocations();
        return res.status(200).json({ success: true, count: data.length, data });
      } catch (error) {
        return sendInternalServerError(req, res, error, 'tracking.local-buses');
      }
    },
  };
}

const handlers = createTrackingHandlers();
export const updateAssignedTripLocation = handlers.updateAssignedTripLocation;
export const listLocalBusLocations = handlers.listLocalBusLocations;
