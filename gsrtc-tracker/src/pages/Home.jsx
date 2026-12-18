import Hero from "../components/Hero.jsx";
import SearchCard from "../components/SearchCard.jsx";
import ExploreServices from "../components/ExploreServices.jsx";
import PopularRoutes from "../components/PopularRoutes.jsx";
import WhyChooseUs from "../components/WhyChooseUs.jsx";
import NearbyStops from "../components/NearbyStops.jsx";
import OffersCoupons from "../components/OffersCoupons.jsx";
import LocalBusCta from "../components/LocalBusCta.jsx";
import Features from "../components/Features.jsx";
import HowItWorks from "../components/HowItWorks.jsx";
import Statistics from "../components/Statistics.jsx";

export default function Home() {
  return (
    <>
      <Hero />

      {/* Main Search Module matching MyBus reference */}
      <section id="search" className="container-page scroll-mt-20 mt-5 pb-6">
        <SearchCard />
      </section>

      {/* Explore Services section */}
      <ExploreServices />

      {/* Popular Intercity Routes */}
      <PopularRoutes />

      {/* Why Choose Safarix Section */}
      <WhyChooseUs />

      {/* Nearby Stops section */}
      <NearbyStops />

      {/* Offers and Coupons section */}
      <OffersCoupons />

      {/* Local Bus Tracking CTA */}
      <LocalBusCta />

      {/* Core Features & System Overview */}
      <Features />
      <HowItWorks />
      <Statistics />
    </>
  );
}
