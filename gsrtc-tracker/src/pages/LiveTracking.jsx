import { Navigate, useParams } from "react-router-dom";
import LiveBusStatus from "../components/LiveBusStatus.jsx";
import { getCurrentUser } from "../utils/authUtils.js";

const isMongoId = (value) => /^[0-9a-f]{24}$/i.test(String(value || ""));

// Live tracking is read from the backend for buses on the passenger's confirmed bookings.
export default function LiveTracking() {
  const { id } = useParams();
  if (!getCurrentUser()) return <Navigate to="/login" replace />;
  if (!isMongoId(id)) return <Navigate to="/profile/bookings" replace />;
  return <LiveBusStatus busId={id} />;
}
