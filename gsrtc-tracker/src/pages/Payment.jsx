import { useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigate, Navigate } from "react-router-dom";
import { Arrow, DotsVertical, Wallet, Check } from "../components/icons.jsx";
import BookingProgress from "../components/BookingProgress.jsx";
import { isPassengerValid } from "../utils/passengerUtils.js";
import { getCurrentUser, restoreCurrentUser } from "../utils/authUtils.js";
import apiClient from "../utils/apiClient.js";
import { loadRazorpayCheckout } from "../utils/razorpayCheckout.js";
import { readPaymentOrderAmount, readServerBookingPrice } from "../utils/fareUtils.js";

export default function Payment() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { bus, selectedSeats = [], passengers = {}, journeyDate, scheduleId } = location.state || {};
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  const [paymentConfig, setPaymentConfig] = useState({ loaded: false, enabled: false });
  const [bookingConfig, setBookingConfig] = useState({
    loaded: false,
    localDemoEnabled: false,
    demoPaymentEnabled: false,
  });
  const [paymentOption, setPaymentOption] = useState("UPI");
  const [selectedMethod, setSelectedMethod] = useState("wallet"); // wallet | upi | card | netbanking
  const [walletBalance, setWalletBalance] = useState(() => Number(getCurrentUser()?.walletBalance ?? 0));
  const [retryBooking, setRetryBooking] = useState(null);
  const [authoritativeAmount, setAuthoritativeAmount] = useState(() =>
    readServerBookingPrice(location.state?.priceQuote)
  );
  const localDemoRequestId = useRef(null);

  useEffect(() => {
    let active = true;
    restoreCurrentUser().then((restored) => {
      if (active && restored) setWalletBalance(Number(restored.walletBalance ?? 0));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .get("/payments/config")
      .then((response) => {
        if (active)
          setPaymentConfig({
            loaded: true,
            enabled: response?.data?.enabled === true,
            keyId: response?.data?.keyId || "",
          });
      })
      .catch(() => {
        if (active) setPaymentConfig({ loaded: true, enabled: false });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .get("/bookings/config")
      .then((response) => {
        if (active)
          setBookingConfig({
            loaded: true,
            localDemoEnabled: response?.data?.localDemoEnabled === true,
            demoPaymentEnabled: response?.data?.demoPaymentEnabled === true,
          });
      })
      .catch(() => {
        if (active)
          setBookingConfig({ loaded: true, localDemoEnabled: false, demoPaymentEnabled: false });
      });
    return () => {
      active = false;
    };
  }, []);

  if (!bus) return <Navigate to="/search" replace />;
  if (!selectedSeats.length) return <Navigate to={`/bus/${id}/book`} replace />;
  if (!selectedSeats.every((seat) => passengers[seat] && isPassengerValid(passengers[seat])))
    return <Navigate to={`/bus/${id}/passengers`} replace />;
  if (!scheduleId) return <Navigate to="/search" replace />;
  if (!getCurrentUser())
    return (
      <Navigate
        to="/login"
        replace
        state={{ redirectTo: { pathname: `/bus/${id}/payment`, state: location.state } }}
      />
    );

  const holdSeats = async () => {
    setIsProcessing(true);
    setError("");
    let holdBooking = retryBooking;
    try {
      if (!holdBooking && bookingConfig.localDemoEnabled && !bookingConfig.demoPaymentEnabled) {
        if (!localDemoRequestId.current)
          localDemoRequestId.current =
            globalThis.crypto?.randomUUID?.() ||
            `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const response = await apiClient.post(
          "/bookings/local-demo",
          {
            scheduleId,
            seats: selectedSeats.map((seatNumber) => ({ seatNumber, ...passengers[seatNumber] })),
          },
          { headers: { "Idempotency-Key": localDemoRequestId.current } }
        );
        const booking = response?.data;
        if (
          !booking?.id ||
          booking.status !== "PENDING" ||
          booking.bookingMode !== "LOCAL_DEMO" ||
          booking.paymentStatus === "PAID" ||
          booking.ticketReference
        ) {
          throw new Error("The booking service did not confirm an unpaid local-demo booking.");
        }
        const bookingAmount = readServerBookingPrice(booking);
        if (bookingAmount === null)
          throw new Error("The booking service did not return valid server pricing.");
        setAuthoritativeAmount(bookingAmount);
        navigate(`/bus/${id}/confirmation`, { replace: true, state: { booking, localDemoSaved: true } });
        return;
      }
      if (!holdBooking) {
        const response = await apiClient.post("/bookings", {
          scheduleId,
          ...(bookingConfig.demoPaymentEnabled ? { bookingMode: "DEMO_PAYMENT" } : {}),
          seats: selectedSeats.map((seatNumber) => ({ seatNumber, ...passengers[seatNumber] })),
        });
        holdBooking = response?.data;
        if (!holdBooking?.id || holdBooking.status !== "PENDING")
          throw new Error("The booking service did not confirm a valid seat hold.");
        setRetryBooking(holdBooking);
      }
      const booking = holdBooking;
      const bookingAmount = readServerBookingPrice(booking);
      if (bookingAmount === null)
        throw new Error("The booking service did not return valid server pricing.");
      setAuthoritativeAmount(bookingAmount);
      if (selectedMethod === "wallet") {
        const response = await apiClient.post(`/payments/bookings/${booking.id}/wallet`, {
          amount: bookingAmount,
        });
        const payment = response?.data;
        if (typeof payment?.walletBalance === "number") {
          setWalletBalance(payment.walletBalance);
        }
        await restoreCurrentUser().catch(() => null);
        const refreshed = await apiClient.get(`/bookings/${booking.id}`);
        if (payment?.status === "CONFIRMED" && refreshed?.data?.ticketReference) {
          navigate(`/bus/${id}/confirmation`, {
            replace: true,
            state: { booking: refreshed.data },
          });
        } else {
          throw new Error("Wallet payment could not be confirmed. Retry while the seat hold is active.");
        }
        return;
      }
      if (bookingConfig.demoPaymentEnabled) {
        const response = await apiClient.post(`/payments/bookings/${booking.id}/demo`, {
          amount: bookingAmount,
          currency: "INR",
          paymentOption,
        });
        const payment = response?.data;
        const refreshed = await apiClient.get(`/bookings/${booking.id}`);
        if (payment?.status === "CONFIRMED" && payment?.demo === true && refreshed?.data?.ticketReference) {
          navigate(`/bus/${id}/confirmation`, {
            replace: true,
            state: { booking: refreshed.data, demoPayment: true },
          });
        } else {
          throw new Error("Demo payment could not be confirmed. Retry while the seat hold is active.");
        }
        return;
      }
      if (paymentConfig.enabled) {
        const orderResponse = retryBooking
          ? await apiClient.post(`/payments/bookings/${booking.id}/retry`, {})
          : await apiClient.post(`/payments/bookings/${booking.id}/order`, {});
        const order = orderResponse?.data;
        const orderAmount = readPaymentOrderAmount(order, bookingAmount);
        if (!order?.orderId || !order?.keyId || orderAmount === null) {
          setError(
            "The payment order amount did not match the server booking price. Checkout was not opened."
          );
          return;
        }
        setAuthoritativeAmount(orderAmount);
        if (!(await loadRazorpayCheckout())) {
          setError(
            "Test checkout could not be loaded. Your booking and seat hold remain unpaid; try again while the hold is active."
          );
          return;
        }
        const checkout = new window.Razorpay({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: "Safarix Transit Tracker",
          description: `Booking ${booking.pnr}`,
          order_id: order.orderId,
          handler: async (checkoutResult) => {
            try {
              const verified = await apiClient.post(
                `/payments/bookings/${booking.id}/verify`,
                checkoutResult
              );
              const refreshed = await apiClient.get(`/bookings/${booking.id}`);
              if (
                verified?.data?.status === "CONFIRMED" &&
                refreshed?.data?.status === "CONFIRMED" &&
                refreshed?.data?.ticketReference
              ) {
                navigate(`/bus/${id}/confirmation`, { replace: true, state: { booking: refreshed.data } });
              } else {
                navigate(`/bus/${id}/confirmation`, {
                  replace: true,
                  state: {
                    booking: refreshed?.data || booking,
                    paymentError:
                      "Payment needs server review. No confirmed ticket has been issued.",
                  },
                });
              }
            } catch (verifyError) {
              navigate(`/bus/${id}/confirmation`, {
                replace: true,
                state: {
                  booking,
                  paymentError:
                    verifyError.message ||
                    "Payment is awaiting server verification. No ticket is confirmed.",
                },
              });
            }
          },
          modal: {
            ondismiss: () => {
              setIsProcessing(false);
            },
          },
          theme: { color: "#1E60E8" },
        });
        checkout.on("payment.failed", () => {
          setRetryBooking(booking);
          setError(
            "The provider reported a failed attempt. Your booking and seat hold remain active; retry payment for this booking before the hold expires."
          );
          setIsProcessing(false);
        });
        checkout.open();
        return;
      }
      navigate(`/bus/${id}/confirmation`, { replace: true, state: { booking } });
    } catch (err) {
      if (err.data?.code === "PAYMENT_PROVIDER_TEST_MODE_DISABLED") {
        setPaymentConfig({ loaded: true, enabled: false });
      }
      if (holdBooking && paymentConfig.enabled) {
        setRetryBooking(holdBooking);
        setError(
          err.message ||
            "Checkout could not start. Your booking remains unpaid; retry while its seat hold is active."
        );
        return;
      }
      setError(err.message || "Unable to hold these seats. Refresh availability and try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const localDemoEnabled = bookingConfig.localDemoEnabled && !bookingConfig.demoPaymentEnabled;
  const demoPaymentEnabled = bookingConfig.demoPaymentEnabled;

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        <BookingProgress currentStep={5} />
        {/* Blue Header Banner matching Screenshot 2026-10-14 182311.png */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20 hover:bg-white/25 transition-all"
              >
                <Arrow className="h-4 w-4 rotate-180" />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  Payment method 💳
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                  {bus.from} → {bus.to} · {journeyDate || "Today"}
                </p>
              </div>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20">
              <DotsVertical className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8 items-start">
          <div className="min-w-0">

        {/* Amount Payable Card matching Screenshot 2026-10-14 182311.png */}
        <div className="card p-6 rounded-3xl bg-white border border-paper-line shadow-sm text-center mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-400">
            Amount payable 💰
          </span>
          <p className="font-mono text-3xl sm:text-4xl font-extrabold text-ink mt-2 tnum">
            {authoritativeAmount === null ? "—" : `₹ ${authoritativeAmount}`}
          </p>
          <p className="text-xs text-ink-400 mt-1">
            {selectedSeats.length} {selectedSeats.length === 1 ? "seat" : "seats"} ({[...selectedSeats].sort().join(", ")})
          </p>
        </div>

        {/* Recommended: Safarix Wallet Card matching Screenshot 2026-10-14 182311.png */}
        <div className="mb-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-3 pl-1">
            Recommended ⭐
          </h2>

          <div
            onClick={() => setSelectedMethod("wallet")}
            className={`card p-5 rounded-2xl border cursor-pointer transition-all ${
              selectedMethod === "wallet"
                ? "border-signal bg-signal-dim/30 shadow-md ring-2 ring-signal/20"
                : "border-paper-line bg-white hover:border-signal/50"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-signal-dim text-signal">
                  <Wallet className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-ink">Safarix Wallet 👛</h3>
                  <p className="text-xs text-ink-400 font-medium">
                    Balance ₹ {walletBalance.toLocaleString("en-IN")}/-
                  </p>
                </div>
              </div>

              <div
                className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-all ${
                  selectedMethod === "wallet"
                    ? "border-signal bg-signal text-white"
                    : "border-paper-line bg-white"
                }`}
              >
                {selectedMethod === "wallet" && <Check className="h-3 w-3 stroke-[3]" />}
              </div>
            </div>

            {/* When Wallet selected: Pay Now button inside the card matching reference! */}
            {selectedMethod === "wallet" && (
              <div className="mt-5 pt-4 border-t border-paper-line/80 space-y-2.5">
                {authoritativeAmount !== null && walletBalance < authoritativeAmount && (
                  <p className="text-xs font-semibold text-status-error">
                    Insufficient wallet balance (need ₹ {authoritativeAmount.toLocaleString("en-IN")}).
                  </p>
                )}
                <button
                  type="button"
                  disabled={
                    isProcessing ||
                    !paymentConfig.loaded ||
                    !bookingConfig.loaded ||
                    (authoritativeAmount !== null && walletBalance < authoritativeAmount)
                  }
                  onClick={holdSeats}
                  className="btn-primary w-full py-3.5 rounded-xl font-bold text-sm shadow-md"
                >
                  {isProcessing
                    ? (demoPaymentEnabled ? "Confirming demo payment…" : localDemoEnabled ? "Saving demo booking…" : "Paying with wallet…")
                    : "Pay now 💳"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* UPI & Digital Payment Options matching Screenshot 2026-10-14 182311.png */}
        <div className="mb-8">
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-3 pl-1">
            UPI Payment 📱
          </h2>

          <div className="card p-6 rounded-3xl bg-white border border-paper-line shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* GPay */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod("gpay");
                  setPaymentOption("UPI");
                }}
                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all flex-1 min-w-[70px] ${
                  selectedMethod === "gpay"
                    ? "border-signal bg-signal-dim/40 shadow-xs"
                    : "border-paper-line hover:border-signal/40"
                }`}
              >
                <div className="h-10 w-10 rounded-full bg-paper-dim flex items-center justify-center font-bold text-xs text-ink">
                  GPay
                </div>
                <span className="text-[11px] font-semibold text-ink">GPay</span>
              </button>

              {/* Paytm */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod("paytm");
                  setPaymentOption("UPI");
                }}
                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all flex-1 min-w-[70px] ${
                  selectedMethod === "paytm"
                    ? "border-signal bg-signal-dim/40 shadow-xs"
                    : "border-paper-line hover:border-signal/40"
                }`}
              >
                <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs">
                  Paytm
                </div>
                <span className="text-[11px] font-semibold text-ink">Paytm</span>
              </button>

              {/* PhonePe */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod("phonepe");
                  setPaymentOption("UPI");
                }}
                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all flex-1 min-w-[70px] ${
                  selectedMethod === "phonepe"
                    ? "border-signal bg-signal-dim/40 shadow-xs"
                    : "border-paper-line hover:border-signal/40"
                }`}
              >
                <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-xs">
                  पे
                </div>
                <span className="text-[11px] font-semibold text-ink">PhonePe</span>
              </button>

              {/* More: Card / Netbanking */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod("more");
                  setPaymentOption("CARD");
                }}
                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all flex-1 min-w-[70px] ${
                  selectedMethod === "more"
                    ? "border-signal bg-signal-dim/40 shadow-xs"
                    : "border-paper-line hover:border-signal/40"
                }`}
              >
                <div className="h-10 w-10 rounded-full bg-paper-dim flex items-center justify-center font-bold text-xs text-signal">
                  + 2
                </div>
                <span className="text-[11px] font-semibold text-ink">+ 2 more</span>
              </button>
            </div>

            {selectedMethod !== "wallet" && (
              <div className="mt-6 pt-4 border-t border-paper-line">
                <button
                  type="button"
                  disabled={isProcessing || !paymentConfig.loaded || !bookingConfig.loaded}
                  onClick={holdSeats}
                  className="btn-primary w-full py-3.5 rounded-xl font-bold text-sm shadow-md"
                >
                  {isProcessing
                    ? "Processing checkout…"
                    : demoPaymentEnabled
                      ? `Pay Now (Demo · ₹ ${authoritativeAmount})`
                      : localDemoEnabled
                        ? "Save Unpaid Demo Booking"
                        : paymentConfig.enabled
                          ? `Pay via ${selectedMethod.toUpperCase()} (₹ ${authoritativeAmount})`
                          : "Hold Seats"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Demo / System Notice */}
        <div className="p-4 rounded-2xl bg-paper-dim border border-paper-line text-xs text-ink-600 space-y-1">
          <p className="font-bold text-ink">
            {demoPaymentEnabled
              ? "DEMO PAYMENT MODE — Not Actual Payment"
              : localDemoEnabled
                ? "Local Demo Mode"
                : paymentConfig.enabled
                  ? "Test Checkout Enabled"
                  : "Seat Reservation Mode"}
          </p>
          <p>
            {demoPaymentEnabled
              ? "Simulates booking confirmation and ticket issuance without charging money."
              : localDemoEnabled
                ? "Saves an unpaid pending reservation for 15 minutes."
                : paymentConfig.enabled
                  ? "Uses Razorpay test mode credentials."
                  : "Places an unpaid 15 minute hold on selected seats."}
          </p>
        </div>

        {error && (
          <div role="alert" className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-status-error text-xs font-semibold">
            {error}
          </div>
        )}
          </div>

          {/* Right Sidebar: Order Overview & Security */}
          <div className="hidden lg:block sticky top-24 space-y-5">
            <div className="card p-6 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h3 className="text-base font-bold text-ink mb-1">Booking Overview 📋</h3>
              <p className="text-xs text-ink-400 mb-4">{bus.busName} ({bus.busNumber})</p>

              <div className="space-y-3 pb-4 border-b border-paper-line text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Route 🗺️:</span>
                  <span className="font-bold text-ink truncate max-w-[170px]">{bus.from} → {bus.to}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Journey Date 📅:</span>
                  <span className="font-bold text-ink">{journeyDate || "Today"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Departure 🕒:</span>
                  <span className="font-mono font-bold text-ink">{bus.departureTime}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Selected Seats 💺:</span>
                  <span className="font-mono font-bold text-signal">{[...selectedSeats].sort().join(", ")}</span>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between">
                <span className="text-xs text-ink-400 font-medium">Final Amount 💰</span>
                <span className="font-mono text-2xl font-extrabold text-signal">
                  {authoritativeAmount === null ? "—" : `₹ ${authoritativeAmount}`}
                </span>
              </div>
            </div>

            <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold text-ink mb-2">
                <Check className="h-4 w-4 text-emerald-600" />
                <span>Review before paying 🛡️</span>
              </div>
              <p className="text-[11px] text-ink-400 leading-relaxed">
                Confirm the trip, selected seats and total amount before submitting payment through the available payment option.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
