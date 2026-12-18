import { Bus, BusLocation, Cancellation, ContactMessage, GroupBookingRequest, Route, RouteStop, Schedule, SosAlert } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { buildLocations, keyStopsFor, rankPopularRoutes } from '../utils/searchMeta.js';
import { locationFreshness } from '../utils/liveStatus.js';

const todayKey = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// ---- Public: city suggestions and popular routes, straight from the database ----
export const getSearchMeta = async (req, res) => {
  try {
    const routes = await Route.find({ status: 'ACTIVE', routeCategory: 'INTERCITY' }).select('source destination distanceKm durationMinutes').lean();
    const routeIds = routes.map((route) => route._id);
    const [stops, schedules] = await Promise.all([
      RouteStop.find({ routeId: { $in: routeIds } }).select('stopName').lean(),
      Schedule.find({ routeId: { $in: routeIds }, travelDate: { $gte: todayKey() }, status: { $in: ['SCHEDULED', 'RUNNING', 'DELAYED'] } }).select('routeId baseFare departureTime arrivalTime').lean(),
    ]);
    const routeById = new Map(routes.map((route) => [String(route._id), route]));
    return res.json({ success: true, data: { locations: buildLocations(routes, stops), popularRoutes: rankPopularRoutes(schedules, routeById, 6) } });
  } catch (err) { return sendInternalServerError(req, res, err, 'search.meta'); }
};

// ---- Public: local (city) bus network: routes with stops, and buses linked to routes ----
export const getLocalNetwork = async (req, res) => {
  try {
    const routes = await Route.find({ status: 'ACTIVE', routeCategory: 'LOCAL' }).sort({ routeCode: 1 }).lean();
    const stops = await RouteStop.find({ routeId: { $in: routes.map((route) => route._id) } }).sort({ stopOrder: 1 }).lean();
    const stopsByRoute = new Map();
    stops.forEach((stop) => { const key = String(stop.routeId); stopsByRoute.set(key, [...(stopsByRoute.get(key) || []), stop]); });

    const localRoutes = routes.map((route) => {
      const list = stopsByRoute.get(String(route._id)) || [];
      const stopList = list.length ? list.map((stop) => ({ stopId: `${route.routeCode}-S${stop.stopOrder}`, name: stop.stopName, minutesFromPrev: stop.minutesFromPrevStop || 0, fareFromSource: stop.fareFromSource || 0 }))
        : [{ stopId: `${route.routeCode}-S1`, name: route.source, minutesFromPrev: 0, fareFromSource: 0 }, { stopId: `${route.routeCode}-S2`, name: route.destination, minutesFromPrev: route.durationMinutes || 0, fareFromSource: 0 }];
      return { routeId: route.routeCode, name: route.routeCode, routeName: route.routeName, origin: route.source, destination: route.destination, keyStops: keyStopsFor(stopList.map((stop) => stop.name)), stops: stopList };
    });

    const routeCodeById = new Map(routes.map((route) => [String(route._id), route.routeCode]));
    const buses = await Bus.find({ busCategory: 'LOCAL', status: 'ACTIVE' }).select('busNumber registrationNumber assignedConductorId').lean();
    const schedules = await Schedule.find({ busId: { $in: buses.map((bus) => bus._id) }, routeId: { $in: routes.map((route) => route._id) } }).sort({ travelDate: -1 }).select('busId routeId').lean();
    const routeByBus = new Map();
    schedules.forEach((schedule) => { if (!routeByBus.has(String(schedule.busId))) routeByBus.set(String(schedule.busId), routeCodeById.get(String(schedule.routeId))); });

    const localBuses = buses.filter((bus) => routeByBus.get(String(bus._id))).map((bus) => ({
      busId: bus.busNumber, dbId: String(bus._id), routeId: routeByBus.get(String(bus._id)), busNumber: bus.busNumber, registration: bus.registrationNumber,
      conductorId: bus.assignedConductorId ? String(bus.assignedConductorId) : null,
    }));
    return res.json({ success: true, data: { routes: localRoutes, buses: localBuses } });
  } catch (err) { return sendInternalServerError(req, res, err, 'tracking.localNetwork'); }
};

// ---- Admin: buses on running trips with their latest reported location ----
export const listAdminLiveBuses = async (req, res) => {
  try {
    const schedules = await Schedule.find({ status: { $in: ['RUNNING', 'DELAYED'] } }).limit(200)
      .populate('busId', 'busNumber busName currentCrowdStatus busCategory').populate('routeId', 'routeName source destination').lean();
    const latest = await BusLocation.aggregate([
      { $match: { scheduleId: { $in: schedules.map((schedule) => schedule._id) } } },
      { $sort: { timestamp: -1 } },
      { $group: { _id: '$scheduleId', doc: { $first: '$$ROOT' } } },
    ]);
    const byTrip = new Map(latest.map((row) => [String(row._id), row.doc]));
    const data = schedules.filter((schedule) => schedule.busId).map((schedule) => {
      const last = byTrip.get(String(schedule._id));
      return {
        scheduleId: String(schedule._id), busNumber: schedule.busId.busNumber, busName: schedule.busId.busName, category: schedule.busId.busCategory,
        route: schedule.routeId?.routeName || '', routeLabel: schedule.routeId ? `${schedule.routeId.source} → ${schedule.routeId.destination}` : '', status: schedule.status, crowd: schedule.busId.currentCrowdStatus,
        departureTime: schedule.departureTime, arrivalTime: schedule.arrivalTime,
        locationStatus: locationFreshness(last?.timestamp),
        location: last ? { latitude: last.latitude, longitude: last.longitude, speedKmh: last.speedKmh, timestamp: last.timestamp } : null,
      };
    });
    return res.json({ success: true, data });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.liveBuses'); }
};

// ---- Admin: things needing attention, for the header bell ----
export const getAdminAlerts = async (req, res) => {
  try {
    const [sos, refunds, messages, groups, delayed] = await Promise.all([
      SosAlert.find({ status: 'OPEN' }).sort({ createdAt: -1 }).limit(5).select('message createdAt').lean(),
      Cancellation.countDocuments({ refundStatus: { $in: ['PENDING', 'FAILED'] } }),
      ContactMessage.countDocuments({ status: 'NEW' }),
      GroupBookingRequest.countDocuments({ status: 'PENDING' }),
      Schedule.countDocuments({ status: 'DELAYED' }),
    ]);
    const items = [
      ...sos.map((row) => ({ id: `sos-${row._id}`, title: 'Open SOS alert', message: row.message || 'A passenger needs help.', time: row.createdAt, severity: 'danger', to: '/admin/sos' })),
      ...(refunds ? [{ id: 'refunds', title: `${refunds} refund${refunds > 1 ? 's' : ''} waiting`, message: 'Process or settle pending refunds.', time: null, severity: 'warning', to: '/admin/refunds' }] : []),
      ...(groups ? [{ id: 'groups', title: `${groups} group request${groups > 1 ? 's' : ''} pending`, message: 'Review and allocate buses.', time: null, severity: 'info', to: '/admin/group-reservations' }] : []),
      ...(messages ? [{ id: 'messages', title: `${messages} new contact message${messages > 1 ? 's' : ''}`, message: 'Passengers are waiting for a reply.', time: null, severity: 'info', to: '/admin/contact-messages' }] : []),
      ...(delayed ? [{ id: 'delayed', title: `${delayed} delayed trip${delayed > 1 ? 's' : ''}`, message: 'Check the schedules page.', time: null, severity: 'warning', to: '/admin/schedules' }] : []),
    ];
    return res.json({ success: true, data: items, unread: items.length });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.alerts'); }
};
