import { Booking, Bus, Payment, Route, Schedule, SosAlert, User } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';

const startOfDay = (date) => {
  const value = new Date(date);
  value.setUTCHours(0, 0, 0, 0);
  return value;
};
const localDateKey = (value) => {
  const date = new Date(value);
  return date.toISOString().slice(0, 10);
};

export const getAdminDashboard = async (req, res) => {
  try {
    const today = startOfDay(new Date());
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
    const [
      totalUsers,
      totalBuses,
      activeBuses,
      maintenanceBuses,
      routes,
      schedules,
      activeSchedules,
      delayedSchedules,
      highCrowdBuses,
      todayBookings,
      todayRevenue,
      recentBookings,
      recentPayments,
    ] = await Promise.all([
      User.countDocuments({ role: 'USER' }),
      Bus.countDocuments(),
      Bus.countDocuments({ status: { $in: ['ACTIVE', 'ON_TRIP'] } }),
      Bus.countDocuments({ status: 'MAINTENANCE' }),
      Route.find().select('routeCode routeName source destination').lean(),
      Schedule.countDocuments(),
      Schedule.countDocuments({ status: { $in: ['SCHEDULED', 'RUNNING', 'DELAYED'] } }),
      Schedule.countDocuments({ status: 'DELAYED' }),
      Bus.countDocuments({ currentCrowdStatus: { $in: ['HIGH', 'FULL'] } }),
      Booking.countDocuments({ bookedAt: { $gte: today, $lt: tomorrow }, status: { $ne: 'CANCELLED' } }),
      Payment.aggregate([
        { $match: { paidAt: { $gte: today, $lt: tomorrow }, status: 'PAID' } },
        { $group: { _id: null, amount: { $sum: '$amount' } } },
      ]),
      Booking.find({ bookedAt: { $gte: sevenDaysAgo, $lt: tomorrow }, status: { $ne: 'CANCELLED' } })
        .select('bookedAt routeId')
        .lean(),
      Payment.find({ paidAt: { $gte: sevenDaysAgo, $lt: tomorrow }, status: 'PAID' })
        .select('paidAt amount')
        .lean(),
    ]);

    const dailyBookings = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(sevenDaysAgo);
      day.setUTCDate(day.getUTCDate() + index);
      const key = localDateKey(day);
      return {
        date: key,
        label: day.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        bookings: recentBookings.filter((item) => localDateKey(item.bookedAt) === key).length,
        revenue: recentPayments
          .filter((item) => localDateKey(item.paidAt) === key)
          .reduce((sum, item) => sum + Number(item.amount || 0), 0),
      };
    });

    const routeCounts = new Map();
    recentBookings.forEach((booking) => {
      const id = String(booking.routeId);
      routeCounts.set(id, (routeCounts.get(id) || 0) + 1);
    });
    const routeDemand = routes
      .map((route) => ({
        id: String(route._id),
        code: route.routeCode,
        name: route.routeName || `${route.source} → ${route.destination}`,
        bookings: routeCounts.get(String(route._id)) || 0,
      }))
      .sort((a, b) => b.bookings - a.bookings);

    const openSosAlerts = await SosAlert.countDocuments({ status: 'OPEN' });
    return res.status(200).json({
      success: true,
      data: {
        totals: {
          users: totalUsers,
          buses: totalBuses,
          activeBuses,
          maintenanceBuses,
          routes: routes.length,
          schedules,
          activeSchedules,
          delayedSchedules,
          highCrowdBuses,
          openSosAlerts,
          todayBookings,
          todayRevenue: todayRevenue[0]?.amount || 0,
        },
        dailyBookings,
        routeDemand,
        asOf: new Date().toISOString(),
      },
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'admin.dashboard');
  }
};
