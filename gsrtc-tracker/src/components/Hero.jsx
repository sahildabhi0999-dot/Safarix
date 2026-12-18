import { Link } from "react-router-dom";
import { Arrow, Bell, BusMark, Heart, CuteBusLogo } from "./icons.jsx";
import { getCurrentUser } from "../utils/authUtils.js";

export default function Hero() {
  const user = getCurrentUser();
  const userName = user?.name || user?.fullName || "Traveler";

  return (
    <section className="home-hero pt-14 pb-0 sm:pt-16 sm:pb-0">
      <div className="container-page">
        <div className="home-hero__panel">
          <div className="home-hero__copy">
            <div className="home-hero__welcome">
              <CuteBusLogo className="h-9 w-9" />
              <span>Welcome, {userName} 👋</span>
            </div>

            <span className="home-hero__eyebrow"><span aria-hidden="true">✨</span> Thoughtful travel starts here</span>
            <h1>
              <span>Make your next bus</span>
              <span>journey feel simple.</span>
            </h1>
            <p>
              Compare routes, choose your seat, and keep your trip details close from search to arrival.
            </p>

            <div className="home-hero__actions">
              <a href="#search" className="home-hero__primary">
                <span>🧭 Plan your journey</span>
                <Arrow className="h-4 w-4" />
              </a>
              <Link to="/local-bus" className="home-hero__secondary">
                <BusMark className="h-4 w-4" />
                <span>🚌 Live local buses</span>
              </Link>
            </div>

            <div className="home-hero__shortcuts">
              <Link to="/profile/bookings">
                <Heart className="h-4 w-4" /> 🎟️ My bookings
              </Link>
              <Link to="/notifications">
                <Bell className="h-4 w-4" /> 🔔 Trip updates
              </Link>
            </div>
          </div>

          <div className="home-hero__visual">
            <div className="home-hero__orb home-hero__orb--one" />
            <div className="home-hero__orb home-hero__orb--two" />
          </div>
        </div>
      </div>
    </section>
  );
}
