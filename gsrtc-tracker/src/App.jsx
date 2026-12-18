import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { BusMark } from "./components/icons.jsx";
import MainLayout from "./layouts/MainLayout.jsx";

const Home = lazy(() => import("./pages/Home.jsx"));
const About = lazy(() => import("./pages/About.jsx"));
const Contact = lazy(() => import("./pages/Contact.jsx"));
const Search = lazy(() => import("./pages/Search.jsx"));
const BusDetails = lazy(() => import("./pages/BusDetails.jsx"));
const LiveTracking = lazy(() => import("./pages/LiveTracking.jsx"));
const SeatSelection = lazy(() => import("./pages/SeatSelection.jsx"));
const PassengerDetails = lazy(() => import("./pages/PassengerDetails.jsx"));
const BookingSummary = lazy(() => import("./pages/BookingSummary.jsx"));
const Payment = lazy(() => import("./pages/Payment.jsx"));
const BookingConfirmation = lazy(() => import("./pages/BookingConfirmation.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.jsx"));
const GroupBooking = lazy(() => import("./pages/GroupBooking.jsx"));
const Register = lazy(() => import("./pages/Register.jsx"));
const Profile = lazy(() => import("./pages/Profile.jsx"));
const MyBookings = lazy(() => import("./pages/MyBookings.jsx"));
const BookingDetails = lazy(() => import("./pages/BookingDetails.jsx"));
const Notifications = lazy(() => import("./pages/Notifications.jsx"));
const ConductorLogin = lazy(() => import("./pages/ConductorLogin.jsx"));
const ConductorDashboard = lazy(() => import("./pages/ConductorDashboard.jsx"));
const ConductorPassengers = lazy(() => import("./pages/ConductorPassengers.jsx"));
const LocalBus = lazy(() => import("./pages/LocalBus.jsx"));
const LocalBusDetails = lazy(() => import("./pages/LocalBusDetails.jsx"));
const LocalConductorDashboard = lazy(() => import("./pages/LocalConductorDashboard.jsx"));

function PageLoader() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center">
      <BusMark className="h-8 w-8 text-ink-400" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/group-booking" element={<GroupBooking />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/bookings" element={<MyBookings />} />
          <Route path="/profile/bookings/:id" element={<BookingDetails />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/conductor/login" element={<ConductorLogin />} />
          <Route path="/conductor/dashboard" element={<ConductorDashboard />} />
          <Route path="/conductor/passengers" element={<ConductorPassengers />} />
          <Route path="/local-bus" element={<LocalBus />} />
          <Route path="/local-bus/:busId" element={<LocalBusDetails />} />
          {/* No separate local login page: the one Conductor Login handles both account types. */}
          <Route path="/local-conductor/login" element={<Navigate to="/conductor/login" replace />} />
          <Route path="/local-conductor/dashboard" element={<LocalConductorDashboard />} />
          <Route path="/search" element={<Search />} />
          <Route path="/bus/:id" element={<BusDetails />} />
          <Route path="/bus/:id/track" element={<LiveTracking />} />
          <Route path="/bus/:id/book" element={<SeatSelection />} />
          <Route path="/bus/:id/passengers" element={<PassengerDetails />} />
          <Route path="/bus/:id/booking-summary" element={<BookingSummary />} />
          <Route path="/bus/:id/payment" element={<Payment />} />
          <Route path="/bus/:id/confirmation" element={<BookingConfirmation />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
