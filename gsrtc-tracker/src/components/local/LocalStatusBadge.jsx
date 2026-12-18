import { LOCAL_TRIP_STATUS } from "../../utils/localTrackingUtils.js";

const STYLE = {
  [LOCAL_TRIP_STATUS.ACTIVE]: "bg-status-success text-paper",
  [LOCAL_TRIP_STATUS.NOT_STARTED]: "bg-paper-dim text-ink-600",
  [LOCAL_TRIP_STATUS.COMPLETED]: "bg-signal-dim text-signal-ink",
};

// Status chip: coloured square + text, so state never relies on colour alone.
export default function LocalStatusBadge({ tripStatus, label }) {
  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] ${STYLE[tripStatus]}`}
    >
      <span
        className={`h-[6px] w-[6px] bg-current ${tripStatus === LOCAL_TRIP_STATUS.ACTIVE ? "animate-pulse" : ""}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
