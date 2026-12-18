import { formatTicketDate, formatTicketTime } from "../../utils/localTicketUtils.js";

const labelClass = "text-xs font-medium uppercase tracking-[0.1em] text-ink-400";

// A GSRTC local ticket. Used for the conductor's issued-ticket receipt and
// for the passenger's Local Tickets history. It is a travel ticket, NOT a reservation.
export default function LocalTicketCard({ ticket, highlighted = false, id }) {
  const rows = [
    ["Bus 🚌", ticket.busNumber],
    ["Route 🗺️", ticket.routeName],
    ["From 📍", ticket.from],
    ["To 🏁", ticket.to],
    ["Fare 🏷️", `\u20B9${ticket.fare}`],
    ["Issued 🕒", `${formatTicketDate(ticket.issuedAt)}, ${formatTicketTime(ticket.issuedAt)}`],
    ["Conductor 👤", ticket.conductorId],
    ["Status 🚦", ticket.status],
  ];

  return (
    <article id={id} className={`card overflow-hidden ${highlighted ? "border-2 border-signal" : ""}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 bg-ink px-5 py-4 text-paper sm:px-6">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-paper/70">🎫 GSRTC Local Ticket</span>
        <span className="bg-signal px-3 py-1 text-xs font-semibold uppercase tracking-[0.1em] text-white">
          {ticket.status}
        </span>
      </header>
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div>
          <p className={labelClass}>Ticket ID 🎟️</p>
          <p className="mt-1 break-all font-mono text-xl font-semibold text-ink tnum">{ticket.ticketId}</p>
        </div>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map(([label, value]) => (
            <div key={label} className="flex min-w-0 flex-col gap-1">
              <dt className={labelClass}>{label}</dt>
              <dd className="break-words font-mono text-sm text-ink tnum">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="rule-t pt-4 text-xs text-ink-400">
          Issued travel ticket — not a reservation. No seat is assigned and it cannot be cancelled.
        </p>
      </div>
    </article>
  );
}
