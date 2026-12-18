// LOCAL ticket storage and rules (frontend-only demo).
//
// A local ticket is an ISSUED TRAVEL TICKET, not a reservation: no seat, no
// advance booking, no cancellation. Stored under its own key, separate from
// intercity bookings (gsrtc_bookings).
//
// This is the only module that knows tickets live in localStorage — swap
// readTickets()/writeTickets() for API calls when a backend exists.
//
//   { ticketId, busId, busNumber, routeId, routeName, from, to, fare,
//     issuedAt (ISO), conductorId, userId|null, status: "Issued" }

import { getLocalBus } from "../data/localBuses.js";
import { getLocalRoute, getStopIndex, getRouteSummary } from "../data/localRoutes.js";
import { getUsers } from "./authUtils.js";
import { getBookingUserId } from "./bookingUtils.js";

export const LOCAL_TICKETS_KEY = "gsrtc_local_tickets";
export const LOCAL_TICKET_STATUS = { ISSUED: "Issued" };

// Demo fare: Rs 5 base + Rs 5 per stop travelled (Kalupur -> Maninagar = 2 stops = Rs 15).
const BASE_FARE = 5;
const FARE_PER_STOP = 5;

export function getLocalFare(route, fromName, toName) {
  const a = getStopIndex(route, fromName);
  const b = getStopIndex(route, toName);
  if (a === -1 || b === -1 || b <= a) return null;
  return BASE_FARE + FARE_PER_STOP * (b - a);
}

function readTickets() {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_TICKETS_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const writeTickets = (list) => localStorage.setItem(LOCAL_TICKETS_KEY, JSON.stringify(list));

export const getAllLocalTickets = () => readTickets();

// Tickets linked to this passenger account, newest first. No user -> nothing.
export function getUserLocalTickets(user) {
  const userId = getBookingUserId(user);
  if (!userId) return [];
  return readTickets()
    .filter((t) => t.userId === userId)
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

export function getBusTickets(busId) {
  return readTickets()
    .filter((t) => t.busId === busId)
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

// Optional link to a passenger account: a 10-digit mobile or an email.
export function findPassengerUserId(identifier) {
  const id = (identifier ?? "").trim();
  if (!id) return { ok: true, userId: null };
  const byEmail = id.includes("@");
  const key = byEmail ? id.toLowerCase() : id.replace(/\D/g, "");
  const user = getUsers().find((u) => (byEmail ? u.email : u.mobile) === key);
  if (!user) return { ok: false, message: "No passenger account found for that mobile/email. Leave it blank to issue without linking." };
  return { ok: true, userId: getBookingUserId(user) };
}

function nextTicketId(now, tickets) {
  const day = now.toLocaleDateString("en-CA").replaceAll("-", "");
  const used = tickets.filter((t) => t.ticketId.startsWith(`LT-${day}-`)).length;
  return `LT-${day}-${String(used + 1).padStart(3, "0")}`;
}

// Returns { ok: true, ticket } or { ok: false, message }.
export function issueLocalTicket({ busId, from, to, conductorId, passengerIdentifier }) {
  const bus = getLocalBus(busId);
  if (!bus) return { ok: false, message: "Bus not found." };
  if (bus.conductorId !== conductorId) return { ok: false, message: "This bus is not assigned to you." };

  const route = getLocalRoute(bus.routeId);
  if (!from) return { ok: false, message: "Select the boarding stop." };
  if (!to) return { ok: false, message: "Select the destination stop." };
  const fare = getLocalFare(route, from, to);
  if (fare === null) return { ok: false, message: "Destination must come after the boarding stop." };

  const link = findPassengerUserId(passengerIdentifier);
  if (!link.ok) return link;

  const now = new Date();
  const tickets = readTickets();
  const ticket = {
    ticketId: nextTicketId(now, tickets),
    busId: bus.busId,
    busNumber: bus.busNumber,
    routeId: route.routeId,
    routeName: `${route.name} \u2014 ${getRouteSummary(route)}`,
    from,
    to,
    fare,
    issuedAt: now.toISOString(),
    conductorId,
    userId: link.userId,
    status: LOCAL_TICKET_STATUS.ISSUED,
  };
  writeTickets([...tickets, ticket]);
  return { ok: true, ticket };
}

export const formatTicketTime = (iso) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export const formatTicketDate = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
