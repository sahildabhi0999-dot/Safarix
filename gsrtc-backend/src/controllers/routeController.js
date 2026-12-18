import mongoose from 'mongoose';
import { Route, RouteStop, Schedule, Booking } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';

const parseDurationToMinutes = (duration) => {
  if (typeof duration === 'number') return duration;
  const str = String(duration || '');
  const hourMatch = str.match(/(\d+)\s*h/i);
  const minMatch = str.match(/(\d+)\s*m/i);
  const hours = hourMatch ? parseInt(hourMatch[1], 10) : 0;
  const minutes = minMatch ? parseInt(minMatch[1], 10) : 0;
  return hours * 60 + minutes || 60;
};

const formatDuration = (minutes) => {
  const m = Number(minutes) || 0;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${rem < 10 ? '0' : ''}${rem}m`;
};

const parseDistanceToKm = (distance) => {
  if (typeof distance === 'number') return distance;
  const match = String(distance || '').match(/(\d+(\.\d+)?)/);
  return match ? parseFloat(match[1]) : 100;
};

const toTitleCase = (str) => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

const adaptRouteForSafarix = (route, stops = []) => {
  const stopNames = stops.map((s) => (typeof s === 'string' ? s : s.stopName));
  const stopsString = stopNames.join(', ');

  return {
    id: route._id.toString(),
    _id: route._id.toString(),
    routeCode: route.routeCode,
    routeName: route.routeName,
    code: route.routeCode,
    name: route.routeName,
    source: route.source,
    destination: route.destination,
    distance: `${route.distanceKm} km`,
    distanceKm: route.distanceKm,
    duration: formatDuration(route.durationMinutes),
    durationMinutes: route.durationMinutes,
    stops: stopsString,
    stopsArray: stopNames,
    status: toTitleCase(route.status),
    category: route.routeCategory,
    routeCategory: route.routeCategory,
  };
};

/**
 * Normalizes input stops into RouteStop document array
 * Handles string-array: ["Stop A", "Stop B"]
 * Handles comma-separated string: "Stop A, Stop B"
 * Handles object-array: [{ stopName: "Stop A", stopOrder: 1, ... }]
 */
const normalizeStopsInput = (rawStops, routeId) => {
  if (!rawStops) return [];

  let stopItems = [];
  if (typeof rawStops === 'string') {
    stopItems = rawStops
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (Array.isArray(rawStops)) {
    stopItems = rawStops;
  }

  return stopItems.map((item, index) => {
    if (typeof item === 'string') {
      return {
        routeId,
        stopName: item.trim(),
        stopOrder: index + 1,
        distanceFromSourceKm: 0,
        minutesFromPrevStop: 0,
        fareFromSource: 0,
      };
    } else if (typeof item === 'object' && item !== null) {
      return {
        routeId,
        stopName: item.stopName || item.name || `Stop ${index + 1}`,
        stopOrder: item.stopOrder || index + 1,
        distanceFromSourceKm: Number(item.distanceFromSourceKm) || 0,
        minutesFromPrevStop: Number(item.minutesFromPrevStop) || 0,
        fareFromSource: Number(item.fareFromSource) || 0,
      };
    }
    return {
      routeId,
      stopName: String(item),
      stopOrder: index + 1,
    };
  });
};

export const listRoutes = async (req, res) => {
  try {
    const routes = await Route.find().sort({ createdAt: -1 });

    const adapted = await Promise.all(
      routes.map(async (route) => {
        const stops = await RouteStop.find({ routeId: route._id }).sort({ stopOrder: 1 });
        return adaptRouteForSafarix(route, stops);
      })
    );

    return res.status(200).json({
      success: true,
      count: adapted.length,
      data: adapted,
      results: adapted,
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'routes.list');
  }
};

export const getRouteById = async (req, res) => {
  try {
    const { id } = req.params;
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query = { _id: id };
    } else {
      query = { routeCode: id.toUpperCase() };
    }

    const route = await Route.findOne(query);
    if (!route) {
      return res.status(404).json({
        success: false,
        message: 'Route not found.',
      });
    }

    const stops = await RouteStop.find({ routeId: route._id }).sort({ stopOrder: 1 });

    return res.status(200).json({
      success: true,
      data: {
        route: adaptRouteForSafarix(route, stops),
        stops,
      },
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'routes.get');
  }
};

export const createRoute = async (req, res) => {
  try {
    const body = req.body;
    const source = (body.source || '').trim();
    const destination = (body.destination || '').trim();
    const code = (body.code || body.routeCode || `${source.slice(0, 3)}-${destination.slice(0, 3)}`).trim().toUpperCase();
    const name = (body.name || body.routeName || `${source} → ${destination}`).trim();
    const distanceKm = parseDistanceToKm(body.distance || body.distanceKm);
    const durationMinutes = parseDurationToMinutes(body.duration || body.durationMinutes);
    const category = (body.category || body.routeCategory || 'INTERCITY').toUpperCase();
    const status = (body.status || 'ACTIVE').toUpperCase();

    if (!source || !destination) {
      return res.status(400).json({
        success: false,
        message: 'Source and Destination are required.',
      });
    }

    const newRoute = await Route.create({
      routeCode: code,
      routeName: name,
      source,
      destination,
      distanceKm,
      durationMinutes,
      routeCategory: ['INTERCITY', 'LOCAL'].includes(category) ? category : 'INTERCITY',
      status: ['ACTIVE', 'INACTIVE'].includes(status) ? status : 'ACTIVE',
    });

    const stopsToCreate = normalizeStopsInput(body.stops, newRoute._id);
    let createdStops = [];
    if (stopsToCreate.length > 0) {
      createdStops = await RouteStop.insertMany(stopsToCreate);
    }

    return res.status(201).json({
      success: true,
      data: adaptRouteForSafarix(newRoute, createdStops),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'routes.create');
  }
};

export const updateRoute = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const route = await Route.findById(id);
    if (!route) {
      return res.status(404).json({
        success: false,
        message: 'Route not found.',
      });
    }

    if (body.code || body.routeCode) route.routeCode = (body.code || body.routeCode).trim().toUpperCase();
    if (body.name || body.routeName) route.routeName = (body.name || body.routeName).trim();
    if (body.source) route.source = body.source.trim();
    if (body.destination) route.destination = body.destination.trim();
    if (body.category || body.routeCategory) {
      const category = String(body.category || body.routeCategory).toUpperCase();
      if (!['INTERCITY', 'LOCAL'].includes(category)) {
        return res.status(400).json({ success: false, message: 'Route category must be INTERCITY or LOCAL.' });
      }
      route.routeCategory = category;
    }
    if (body.distance || body.distanceKm) route.distanceKm = parseDistanceToKm(body.distance || body.distanceKm);
    if (body.duration || body.durationMinutes) route.durationMinutes = parseDurationToMinutes(body.duration || body.durationMinutes);
    if (body.status) {
      const s = body.status.toUpperCase();
      route.status = ['ACTIVE', 'INACTIVE'].includes(s) ? s : 'ACTIVE';
    }

    await route.save();

    if (body.stops !== undefined) {
      await RouteStop.deleteMany({ routeId: route._id });
      const stopsToCreate = normalizeStopsInput(body.stops, route._id);
      if (stopsToCreate.length > 0) {
        await RouteStop.insertMany(stopsToCreate);
      }
    }

    const updatedStops = await RouteStop.find({ routeId: route._id }).sort({ stopOrder: 1 });

    return res.status(200).json({
      success: true,
      data: adaptRouteForSafarix(route, updatedStops),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'routes.update');
  }
};

export const deleteRoute = async (req, res) => {
  try {
    const { id } = req.params;
    const hasSchedules = await Schedule.exists({ routeId: id });
    const hasBookings = await Booking.exists({ routeId: id });
    if (hasSchedules || hasBookings) {
      return res.status(409).json({ success: false, message: 'Route is referenced by schedules or bookings and cannot be deleted.' });
    }
    const deleted = await Route.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Route not found.',
      });
    }

    await RouteStop.deleteMany({ routeId: id });

    return res.status(200).json({
      success: true,
      message: 'Route deleted successfully.',
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'routes.delete');
  }
};
