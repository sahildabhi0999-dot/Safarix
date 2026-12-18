import { Track, Clock, Map, Bell, Shield, Compass } from "../components/icons.jsx";

const features = [
  {
    icon: Track,
    title: "🚌 Live tracking",
    description:
      "📍 Open a listed trip's tracking view to see location information when it is available for that service.",
  },
  {
    icon: Clock,
    title: "⏰ Schedule details",
    description:
      "🗺️ Review the departure, arrival and duration details listed for a scheduled service.",
  },
  {
    icon: Map,
    title: "🗺️ Route information",
    description:
      "📍 Check the route and stop details shown for the services currently available in Safarix.",
  },
  {
    icon: Bell,
    title: "🔔 Trip notifications",
    description:
      "⏰ Use the notifications page to review trip updates available to your account.",
  },
  {
    icon: Shield,
    title: "🎫 Passenger details",
    description:
      "🧳 Keep your passenger and booking details available from your account during trip planning.",
  },
  {
    icon: Compass,
    title: "🧭 Easy navigation",
    description: "🚌 Search a route, review the listed service, and continue through the booking steps.",
  },
];

export default features;
