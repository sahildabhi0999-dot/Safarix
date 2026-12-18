// Journey date isn't threaded through the search -> details -> seat
// selection flow yet (buses are mock data that "run daily" — see
// data/buses.js), so every page that needs to show a "journey date" uses
// today's date rather than a real selected one. Revisit once a real
// schedule/date model exists. Kept in one place so SeatSelection and
// PassengerDetails can't drift to different formats.
export function todayFormatted() {
  return new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
