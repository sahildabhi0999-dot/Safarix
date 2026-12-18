const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[0-9+()\-\s]{7,20}$/;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

export const validateGroupRequest = (body = {}, today = new Date()) => {
  const data = {
    organization: str(body.organization), contactPerson: str(body.contactPerson), phone: str(body.phone), email: str(body.email).toLowerCase(),
    passengerCount: Number(body.passengerCount), travelDate: str(body.travelDate), routeId: body.routeId || null, requestedBuses: Number(body.requestedBuses ?? 1),
  };
  if (data.organization.length < 2 || data.organization.length > 120) return { error: 'Please enter the organization name.' };
  if (data.contactPerson.length < 2 || data.contactPerson.length > 100) return { error: 'Please enter a contact person.' };
  if (!PHONE.test(data.phone)) return { error: 'Please enter a valid phone number.' };
  if (!EMAIL.test(data.email)) return { error: 'Please enter a valid email address.' };
  if (!Number.isInteger(data.passengerCount) || data.passengerCount < 10 || data.passengerCount > 1000) return { error: 'Group bookings need between 10 and 1000 passengers.' };
  if (!Number.isInteger(data.requestedBuses) || data.requestedBuses < 1 || data.requestedBuses > 50) return { error: 'Requested buses must be between 1 and 50.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.travelDate)) return { error: 'Please choose a travel date.' };
  const travel = new Date(`${data.travelDate}T23:59:59`);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (Number.isNaN(travel.getTime()) || travel < startOfToday) return { error: 'Travel date cannot be in the past.' };
  return { data };
};
