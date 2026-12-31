import { Outlet, useLocation } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Navbar } from "../components/Navbar";

/** The home hero and the account pages run edge to edge and manage their own padding. */
const FULL_BLEED_ROUTES = ["/", "/login", "/register", "/forgot-password", "/mobile-sign-in", "/account/verify-registration"];

export const MainLayout = () => {
  const { pathname } = useLocation();
  const fullBleed = FULL_BLEED_ROUTES.includes(pathname);

  return (
    <div className="site flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className={`grow ${fullBleed ? "" : "container-shell py-8"}`}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
