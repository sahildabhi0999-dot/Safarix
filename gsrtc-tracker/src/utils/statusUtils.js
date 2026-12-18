// Shared bus-status presentation, used anywhere a bus's status is shown
// (search results, bus details). Kept in one place so the label/color for
// a given status can't drift between the two.

export const STATUS_LABEL = {
  "on-time": "On time",
  delayed: "Delayed",
  scheduled: "Scheduled",
  "sold-out": "Sold out",
};

export const STATUS_CLASS = {
  "on-time": "text-status-success",
  delayed: "text-status-error",
  scheduled: "text-ink-400",
  "sold-out": "text-status-error",
};
