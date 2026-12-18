import LocalTicketCard from "./LocalTicketCard.jsx";

// "Local Tickets" tab of My Bookings: the passenger's issued local tickets.
// Read-only — local tickets are not reservations, so there is nothing to cancel.
export default function LocalTicketsPanel({ tickets = [], loading = false, error = "" }) {

  if (loading) return <p role="status" className="py-6 text-sm text-ink-400">Loading local tickets…</p>;
  if (error) return <p role="alert" className="py-6 text-sm text-status-error">{error}</p>;

  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="text-sm text-ink-400">You have no local tickets yet.</p>
        <p className="max-w-md text-sm text-ink-400">
          Local tickets are issued by the conductor when you board. Give the conductor your registered mobile
          number or email to save the ticket here.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-4">
      {tickets.map((ticket) => (
        <li key={ticket.ticketId}>
          <LocalTicketCard ticket={ticket} />
        </li>
      ))}
    </ul>
  );
}
