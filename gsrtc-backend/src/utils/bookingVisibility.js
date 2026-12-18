export const isManifestEligibleSeat = (seat) => seat?.status === 'BOOKED' && seat?.bookingId?.status === 'CONFIRMED';

export const confirmedTicketReference = (booking, ticket) => booking?.status === 'CONFIRMED' ? ticket?.ticketNumber || null : null;
