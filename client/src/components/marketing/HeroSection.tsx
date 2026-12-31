import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Link } from "react-router-dom";
import { BoardingPass } from "./BoardingPass";
import { useLanguage } from "../../hooks/useLanguage";
import { universityService } from "../../services/universityService";
import { getApiAssetUrl } from "../../lib/api";
import type { Country } from "../../types";

/** Destinations that ship with artwork; each is only shown when the API knows the country. */
const FEATURED_DESTINATIONS = [
  { key: "georgia", image: "/design/georgia.webp", codes: ["ge", "geo", "georgia"] },
  { key: "malaysia", image: "/design/malaysia.webp", codes: ["my", "mys", "malaysia"] },
  { key: "turkey", image: "/design/turkey.webp", codes: ["tr", "tur", "turkey", "türkiye", "turkiye"] },
] as const;

const matchesCountry = (country: Country, codes: readonly string[]) => {
  const candidates = [country.code, country.slug, country.name]
    .filter(Boolean)
    .map((value) => String(value).trim().toLocaleLowerCase());

  return candidates.some((candidate) => codes.includes(candidate));
};

const MAX_TILT_DEGREES = 3;

export const HeroSection = () => {
  const { t, language, tv } = useLanguage();
  const reduceMotion = useReducedMotion();
  const isRtl = language === "ar";

  const [countries, setCountries] = useState<Country[]>([]);
  const [selectedCountryId, setSelectedCountryId] = useState("");
  const [typing, setTyping] = useState(false);
  const [tiltEnabled, setTiltEnabled] = useState(false);
  const [isPhone, setIsPhone] = useState(false);

  const sceneRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;

    universityService
      .getAvailableCountries()
      .then((data) => {
        if (active) {
          setCountries(data);
        }
      })
      .catch(() => {
        // Keyword search still works; the destination list just stays empty.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const phoneQuery = window.matchMedia("(max-width: 639px)");
    const syncPhone = () => setIsPhone(phoneQuery.matches);
    syncPhone();
    phoneQuery.addEventListener("change", syncPhone);
    return () => phoneQuery.removeEventListener("change", syncPhone);
  }, []);

  useEffect(() => {
    if (reduceMotion || typeof window === "undefined") {
      return;
    }

    const query = window.matchMedia("(pointer: fine)");
    const sync = () => setTiltEnabled(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [reduceMotion]);

  const selectedCountry = countries.find((country) => country._id === selectedCountryId);

  const countryName = (country?: Country) =>
    country ? (isRtl && country.nameAr ? country.nameAr : tv(country.name)) : "";

  const featured = useMemo(
    () =>
      FEATURED_DESTINATIONS.map((destination) => {
        const country = countries.find((item) => matchesCountry(item, destination.codes));
        return country ? { ...destination, country } : null;
      }).filter((item): item is NonNullable<typeof item> => item !== null),
    [countries]
  );

  const destinationImage =
    FEATURED_DESTINATIONS.find((destination) =>
      selectedCountry ? matchesCountry(selectedCountry, destination.codes) : false
    )?.image || getApiAssetUrl(selectedCountry?.heroImage);

  // ---------- Pointer tilt ----------
  const tiltX = useSpring(0, { stiffness: 120, damping: 18 });
  const tiltY = useSpring(0, { stiffness: 120, damping: 18 });

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!tiltEnabled || typing) {
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const ratioX = (event.clientX - bounds.left) / bounds.width - 0.5;
    const ratioY = (event.clientY - bounds.top) / bounds.height - 0.5;
    tiltY.set(ratioX * MAX_TILT_DEGREES * 2);
    tiltX.set(-ratioY * MAX_TILT_DEGREES * 2);
  };

  const resetTilt = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  useEffect(() => {
    if (typing) {
      resetTilt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typing]);

  // ---------- Scroll scenes ----------
  const { scrollYProgress } = useScroll({
    target: sceneRef,
    offset: ["start start", "end end"],
  });

  const passOpacity = useTransform(scrollYProgress, [0, 0.24], [1, 0]);
  const passScale = useTransform(scrollYProgress, [0, 0.24], [1, 0.94]);
  const passY = useTransform(scrollYProgress, [0, 0.24], [0, -40]);

  const tornOpacity = useTransform(scrollYProgress, [0.2, 0.34, 0.54, 0.64], [0, 1, 1, 0]);
  const tornStubX = useTransform(scrollYProgress, [0.28, 0.5], [0, isRtl ? 70 : -70]);
  const tornStubRotate = useTransform(scrollYProgress, [0.28, 0.5], [0, isRtl ? 7 : -7]);

  const switchOpacity = useTransform(scrollYProgress, [0.6, 0.74], [0, 1]);
  const switchY = useTransform(scrollYProgress, [0.6, 0.74], [40, 0]);

  // The scenes are stacked in one grid cell, so only the visible one may take clicks.
  const passPointerEvents = useTransform(scrollYProgress, (value) => (value < 0.2 ? "auto" : "none"));
  const switchPointerEvents = useTransform(scrollYProgress, (value) => (value > 0.62 ? "auto" : "none"));

  const headingPassOpacity = useTransform(scrollYProgress, [0, 0.18], [1, 0]);
  const headingTearOpacity = useTransform(scrollYProgress, [0.2, 0.32, 0.54, 0.62], [0, 1, 1, 0]);
  const headingSwitchOpacity = useTransform(scrollYProgress, [0.6, 0.72], [0, 1]);

  const headingClass =
    "ticket-font text-center text-[clamp(1.75rem,5.2vw,3.75rem)] font-bold leading-tight text-brand-900";

  const clouds = (
    <>
      <picture>
        <source media="(max-width: 767px)" srcSet="/design/clouds-mobile.webp" />
        <img
          src="/design/clouds.webp"
          alt=""
          aria-hidden="true"
          /* React 18 only forwards the lowercase DOM attribute. */
          {...{ fetchpriority: "high" }}
          decoding="async"
          className="cloud-drift absolute inset-0 h-full w-full object-cover"
        />
      </picture>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-white/30" />
    </>
  );

  const destinationTicket = (
    destination: (typeof featured)[number],
    className = "",
    style?: React.CSSProperties
  ) => (
    <Link
      key={destination.key}
      to={`/programs?country=${destination.country._id}`}
      style={style}
      className={`ticket-font group flex overflow-hidden rounded-[1.4rem] bg-white shadow-[0_24px_60px_rgba(10,25,49,0.26)] transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-900 motion-safe:hover:-translate-y-1 ${className}`}
    >
      <span className="relative h-20 min-w-0 flex-1 sm:h-28">
        <img
          src={destination.image}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-brand-900/55 to-transparent"
        />
        <span className="absolute bottom-1.5 start-3 text-xl font-bold text-white drop-shadow-[0_2px_8px_rgba(10,25,49,0.6)] sm:text-2xl">
          {countryName(destination.country)}
        </span>
      </span>
      <span className="flex w-24 shrink-0 flex-col items-center justify-center gap-1.5 p-2 sm:w-28">
        <span className="truncate text-xs font-bold text-brand-900">
          {countryName(destination.country)}
        </span>
        <span aria-hidden="true" className="ticket-barcode hidden h-6 w-full rounded-sm sm:block" />
        <span className="inline-flex w-full items-center justify-center rounded-full bg-accent px-2 py-1.5 text-[11px] font-bold text-brand-900">
          {t("ticketShowPrograms")}
        </span>
      </span>
    </Link>
  );

  const pass = (
    <BoardingPass
      countries={countries}
      selectedCountry={selectedCountry}
      onCountryChange={setSelectedCountryId}
      onTypingChange={setTyping}
    />
  );

  // Reduced motion: every scene is shown at once, in place, with no animation.
  if (reduceMotion) {
    return (
      <section className="relative isolate overflow-hidden bg-sky-100 py-12">
        {clouds}
        <div className="container-shell relative flex flex-col items-center gap-8">
          <h1 className={headingClass}>{t("heroTicketTitle")}</h1>
          {pass}
          {featured.length ? (
            <div className="w-full max-w-3xl">
              <h2 className={`${headingClass} mt-4`}>{t("heroTicketSwitch")}</h2>
              <p className="mt-2 text-center text-sm font-medium text-brand-900/80">
                {t("heroTicketSwitchBody")}
              </p>
              <div className="mt-6 grid gap-4">
                {featured.map((destination) => destinationTicket(destination))}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section ref={sceneRef} className="scene-clip relative isolate h-[220svh] bg-sky-100">
      <div className="sticky top-0 flex h-[100svh] flex-col items-center justify-center gap-5 overflow-hidden sm:gap-8">
        {clouds}

        {/* Headings share one slot so they cross-fade in place. */}
        <div className="container-shell relative z-10 grid shrink-0 grid-cols-1 grid-rows-1">
          <motion.h1 style={{ opacity: headingPassOpacity }} className={`${headingClass} col-start-1 row-start-1`}>
            {t("heroTicketTitle")}
          </motion.h1>
          <motion.p
            aria-hidden="true"
            style={{ opacity: headingTearOpacity }}
            className={`${headingClass} col-start-1 row-start-1`}
          >
            {t("heroTicketTear")}
          </motion.p>
          <motion.p
            aria-hidden="true"
            style={{ opacity: headingSwitchOpacity }}
            className={`${headingClass} col-start-1 row-start-1`}
          >
            {t("heroTicketSwitch")}
          </motion.p>
        </div>

        {/* Scenes share one stage. */}
        <div
          onPointerMove={handlePointerMove}
          onPointerLeave={resetTilt}
          /* pb on phones keeps the floating assistant clear of the stub and its button. */
          className="container-shell relative z-10 grid w-full grid-cols-1 grid-rows-1 place-items-center pb-20 sm:pb-0"
        >
          {/* Scene A — the live search pass */}
          <motion.div
            style={{
              opacity: passOpacity,
              scale: passScale,
              y: passY,
              rotateX: tiltX,
              rotateY: tiltY,
              pointerEvents: passPointerEvents,
            }}
            className="col-start-1 row-start-1 flex w-full justify-center [perspective:1200px]"
          >
            <motion.div
              /* The pass leans 3° on a wide screen and only 1° once it is stacked. */
              initial={{ y: -180, opacity: 0, rotate: 0 }}
              animate={{ y: 0, opacity: 1, rotate: (isPhone ? 1 : 3) * (isRtl ? 1 : -1) }}
              transition={{ type: "spring", stiffness: 90, damping: 11, mass: 0.9 }}
              className="w-full max-w-4xl"
            >
              {pass}
            </motion.div>
          </motion.div>

          {/* Scene B — the stub is torn off */}
          <motion.div
            aria-hidden="true"
            style={{ opacity: tornOpacity }}
            className="pointer-events-none col-start-1 row-start-1 flex w-full max-w-4xl items-center justify-center gap-4"
          >
            <motion.div
              style={{ x: tornStubX, rotate: tornStubRotate }}
              /* The tear is physical: in RTL the stub sits left, so its cut edge is on the right. */
              className={`ticket-font order-2 flex w-28 shrink-0 flex-col items-center gap-2 rounded-[1.2rem] bg-white p-3 shadow-[0_20px_50px_rgba(10,25,49,0.26)] sm:w-32 ${
                isRtl ? "ticket-torn-end" : "ticket-torn-start"
              }`}
            >
              <span className="truncate text-xs font-bold text-brand-900 sm:text-sm">
                {countryName(selectedCountry) || t("ticketToEmpty")}
              </span>
              <span className="ticket-barcode h-10 w-full rounded-sm sm:h-14" />
              <span className="inline-flex w-full items-center justify-center rounded-full bg-accent px-2 py-1.5 text-[11px] font-bold text-brand-900">
                {t("ticketShowPrograms")}
              </span>
            </motion.div>

            <div
              className={`order-1 relative h-44 min-w-0 flex-1 overflow-hidden rounded-[1.4rem] bg-brand-900 shadow-[0_26px_70px_rgba(10,25,49,0.3)] sm:h-56 ${
                isRtl ? "ticket-torn-start" : "ticket-torn-end"
              }`}
            >
              {destinationImage ? (
                <img
                  src={destinationImage}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : null}
              <span className="absolute inset-0 bg-gradient-to-t from-brand-900/60 to-transparent" />
              <span className="ticket-font absolute bottom-4 start-5 text-3xl font-bold text-white drop-shadow-[0_3px_10px_rgba(10,25,49,0.7)] sm:text-5xl">
                {countryName(selectedCountry) || t("ticketToEmpty")}
              </span>
            </div>
          </motion.div>

          {/* Scene C — three destinations */}
          <motion.div
            style={{ opacity: switchOpacity, y: switchY, pointerEvents: switchPointerEvents }}
            className="col-start-1 row-start-1 grid w-full max-w-4xl gap-4 lg:grid-cols-[1fr_auto] lg:items-center"
          >
            <div className="grid gap-3">
              {featured.map((destination, index) =>
                destinationTicket(destination, "", {
                  transform: `rotate(${(index - 1) * 1.6}deg)`,
                })
              )}
            </div>
            <p className="ticket-font max-w-xs text-center text-sm font-semibold text-brand-900 lg:text-start lg:text-base">
              {t("heroTicketSwitchBody")}
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
