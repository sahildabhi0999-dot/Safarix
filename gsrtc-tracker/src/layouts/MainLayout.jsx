import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import useScrollToTop from "../hooks/useScrollToTop.js";

export default function MainLayout() {
  useScrollToTop();
  const { pathname } = useLocation();
  const isAuthenticationPage = ["/login", "/register", "/conductor/login"].includes(pathname);

  return (
    <div className={`flex min-h-screen flex-col overflow-x-hidden bg-paper ${isAuthenticationPage ? "auth-only-layout" : ""}`}>
      {!isAuthenticationPage && <Navbar />}
      <main className="safarix-page-canvas flex-1">
        <Outlet />
      </main>
      {!isAuthenticationPage && <Footer />}
    </div>
  );
}
