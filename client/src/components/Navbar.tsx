import { useEffect, useRef, useState } from "react";
import { ChevronDown, Languages, Menu, UserCircle2, X } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useLanguage } from "../hooks/useLanguage";
import { BRAND_LOGO_PATH, SITE_NAME } from "../seo/site";
import { dt } from "../utils/dashboardTranslations";
import { getHomeRouteForRole } from "../utils/roleHome";

/** The account pages have a photo right under the bar, so it stays white there. */
const SOLID_ROUTES = ["/login", "/register", "/forgot-password", "/mobile-sign-in", "/account/verify-registration"];

export const Navbar = () => {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const { user, logout } = useAuth();
  const { language, t, toggleLanguage } = useLanguage();
  const { pathname } = useLocation();
  const ar = language === "ar";

  const mainLinks = [
    { href: "/programs", label: t("programs") },
    { href: "/universities", label: t("universities") },
    { href: "/destinations", label: t("destinations") },
    { href: "/services", label: t("servicesEyebrow") },
  ];
  const moreLinks = [
    { href: "/blog", label: ar ? "محطة المعارض" : "Blog" },
    { href: "/about", label: ar ? "من نحن" : "About Us" },
    { href: "/our-event", label: ar ? "فعاليتنا" : "Our Event" },
    { href: "/our-story", label: ar ? "قصتنا" : "Our Story" },
    { href: "/faqs", label: t("faqTitle") },
    { href: "/contact", label: t("contact") },
    ...(!user || user.role === "student" ? [{ href: "/become-agent", label: ar ? "كن وكيلاً" : "Become an Agent" }] : []),
  ];
  const profileHref = user ? getHomeRouteForRole(user.role, user.permissions) : "/login";
  const profileLabel = user?.role === "partner" ? dt(language, "profileHub") : t("dashboard");
  const initials = user?.name?.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  useEffect(() => { setOpen(false); setMoreOpen(false); }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!moreOpen && !open) return;
    const onPointer = (event: PointerEvent) => { if (!moreRef.current?.contains(event.target as Node)) setMoreOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setMoreOpen(false); setOpen(false); } };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [moreOpen, open]);

  const solid = scrolled || open || SOLID_ROUTES.includes(pathname);
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-10 items-center whitespace-nowrap rounded-xl border px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${isActive ? "border-accent bg-orange-50 text-brand-900" : "border-slate-200 bg-white/80 text-brand-900 hover:border-slate-300 hover:bg-white"}`;

  return (
    <header className={`sticky top-0 z-40 border-b transition-colors duration-200 ${solid ? "border-slate-200 bg-white" : "border-transparent bg-transparent"}`}>
      <div className="container-shell flex h-20 items-center justify-between gap-4">
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <img src={BRAND_LOGO_PATH} alt="" className="h-10 w-auto" />
          <span className="ticket-font text-xl font-bold text-brand-900">{SITE_NAME}</span>
        </Link>

        <nav aria-label={ar ? "القائمة الرئيسية" : "Main"} className="hidden items-center gap-5 xl:flex 2xl:gap-7">
          {mainLinks.map((item) => <NavLink key={item.href} to={item.href} className={linkClass}>{item.label}</NavLink>)}
          <div ref={moreRef} className="relative">
            <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)} className={`gap-1.5 ${linkClass({ isActive: moreLinks.some((item) => item.href === pathname) })}`}>
              {ar ? "المزيد" : "More"}
              <ChevronDown className={`h-4 w-4 transition ${moreOpen ? "rotate-180" : ""}`} />
            </button>
            {moreOpen ? (
              <div className="absolute start-0 top-full mt-2 w-60 rounded-2xl bg-white p-2 shadow-[0_18px_44px_rgba(10,25,49,0.22)]">
                {moreLinks.map((item) => (
                  <Link key={item.href} to={item.href} onClick={() => setMoreOpen(false)} className={`block rounded-xl px-4 py-3 text-base font-semibold text-brand-900 hover:bg-brand-50 ${item.href === pathname ? "bg-brand-50" : ""}`}>{item.label}</Link>
                ))}
              </div>
            ) : null}
          </div>
        </nav>

        <div className="hidden shrink-0 items-center gap-2 xl:flex">
          <button type="button" onClick={toggleLanguage} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-base font-semibold text-brand-900 hover:bg-white" aria-label={ar ? "تغيير اللغة إلى الإنجليزية" : "Change language to Arabic"}>
            <Languages size={19} />{t("language")}
          </button>
          {user ? (
            <>
              {user.role === "student" ? (
                <Link to="/student" className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-base font-bold text-brand-900" aria-label={dt(language, "profilePhoto")} title={dt(language, "profilePhoto")}>{initials || <UserCircle2 size={20} />}</Link>
              ) : <Link to={profileHref} className="button-quiet">{profileLabel}</Link>}
              <Link to="/account/security" className="button-quiet">{ar ? "أمان الحساب" : "Account security"}</Link>
              <button type="button" onClick={logout} className="button-navy">{t("logout")}</button>
            </>
          ) : (
            <>
              <Link to="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-base font-semibold text-brand-900 hover:bg-white">{t("login")}</Link>
              <Link to="/register" className="button-navy whitespace-nowrap !px-5">{t("startJourney")}</Link>
            </>
          )}
        </div>

        <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? (ar ? "إغلاق القائمة" : "Close menu") : (ar ? "فتح القائمة" : "Open menu")} className="grid h-12 w-12 place-items-center rounded-full text-brand-900 xl:hidden">
          {open ? <X /> : <Menu />}
        </button>
      </div>

      {open ? (
        <div className="absolute inset-x-0 top-full max-h-[calc(100svh-5rem)] overflow-y-auto border-t border-slate-200 bg-white pb-8 shadow-[0_24px_40px_rgba(10,25,49,0.16)] xl:hidden">
          <div className="container-shell">
            <nav aria-label={ar ? "القائمة الرئيسية" : "Main"} className="grid py-3 sm:grid-cols-2 sm:gap-x-8">
              {[...mainLinks, ...moreLinks].map((item) => (
                <Link key={item.href} to={item.href} onClick={() => setOpen(false)} className={`flex min-h-12 items-center border-b border-slate-200 text-lg font-semibold text-brand-900 ${item.href === pathname ? "text-[#a84300]" : ""}`}>{item.label}</Link>
              ))}
            </nav>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {user ? (
                <>
                  <Link to={user.role === "student" ? "/student" : profileHref} onClick={() => setOpen(false)} className="button-quiet"><UserCircle2 size={20} />{user.role === "student" ? dt(language, "profilePhoto") : profileLabel}</Link>
                  <Link to="/account/security" onClick={() => setOpen(false)} className="button-quiet">{ar ? "أمان الحساب" : "Account security"}</Link>
                  <button type="button" onClick={logout} className="button-navy">{t("logout")}</button>
                </>
              ) : (
                <>
                  <Link to="/register" onClick={() => setOpen(false)} className="button-ticket">{t("startJourney")}</Link>
                  <Link to="/login" onClick={() => setOpen(false)} className="button-navy">{t("login")}</Link>
                </>
              )}
              <button type="button" onClick={toggleLanguage} className="button-quiet"><Languages size={19} />{t("language")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
};
