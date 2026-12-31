import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Link } from "react-router-dom";
import { BoardingPass } from "./BoardingPass";
import { setHeroVisible } from "../../hooks/useHeroVisible";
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
  const [loadFailed, setLoadFailed] = useState(false);
  const [torn, setTorn] = useState(false);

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
        // Keyword search still works; the last scene offers the full programs list instead.
        if (active) setLoadFailed(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Counts as visible while the hero still covers the upper part of the screen.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), { rootMargin: "0px 0px -60% 0px" });
    setHeroVisible(true);
    observer.observe(scene);
    return () => { observer.disconnect(); setHeroVisible(false); };
  }, [reduceMotion]);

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

  // Nothing chosen yet: the torn ticket shows the first destination that has artwork.
  const shownCountry = selectedCountry || featured[0]?.country;
  const shownName = countryName(shownCountry) || (isRtl ? "جورجيا" : "Georgia");
  const shownImage = shownCountry
    ? FEATURED_DESTINATIONS.find((destination) => matchesCountry(shownCountry, destination.codes))?.image ||
      getApiAssetUrl(shownCountry.heroImage)
    : FEATURED_DESTINATIONS[0].image;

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

  // One ticket the whole way through, always solid: the photo comes up on it, the stub is torn
  // off and moves outward, then the ticket leaves upward and three others come in from below.
  const photoClip = useTransform(scrollYProgress, [0.05, 0.27], isRtl ? ["inset(0% 0% 0% 100%)", "inset(0% 0% 0% 0%)"] : ["inset(0% 100% 0% 0%)", "inset(0% 0% 0% 0%)"]);
  const away = isRtl ? -1 : 1;
  const stubX = useTransform(scrollYProgress, [0.24, 0.46], [0, isPhone ? 14 * away : 58 * away]);
  const stubY = useTransform(scrollYProgress, [0.24, 0.46], [0, isPhone ? 34 : 16]);
  const stubRotate = useTransform(scrollYProgress, [0.24, 0.46], [0, (isPhone ? 5 : 8) * away]);
  const passY = useTransform(scrollYProgress, [0.56, 0.78], ["0vh", "-110vh"]);
  const switchY = useTransform(scrollYProgress, [0.58, 0.8], ["100vh", "0vh"]);

  useMotionValueEvent(scrollYProgress, "change", (value) => setTorn(value > 0.235));

  // The scenes are stacked in one grid cell, so only the visible one may take clicks.
  const passPointerEvents = useTransform(scrollYProgress, (value) => (value < 0.12 ? "auto" : "none"));
  const switchPointerEvents = useTransform(scrollYProgress, (value) => (value > 0.7 ? "auto" : "none"));

  const headingPassOpacity = useTransform(scrollYProgress, [0.08, 0.2], [1, 0]);
  const headingTearOpacity = useTransform(scrollYProgress, [0.22, 0.32, 0.54, 0.62], [0, 1, 1, 0]);
  const headingSwitchOpacity = useTransform(scrollYProgress, [0.66, 0.76], [0, 1]);

  /** Tabbing back into the form after scrolling past it brings the form back. */
  const showForm = () => {
    const scene = sceneRef.current;
    if (scene && scrollYProgress.get() > 0.12) window.scrollTo({ top: scene.offsetTop, behavior: "smooth" });
  };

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

  const destinationTicket = (destination: (typeof featured)[number], style?: React.CSSProperties) => (
    <Link
      key={destination.key}
      to={`/programs?country=${destination.country._id}`}
      style={style}
      className="ticket-font tile"
    >
      <span className="tile-main h-[clamp(6rem,16svh,9rem)]">
        <span className="pass-paper !bg-brand-900"><img src={destination.image} alt="" loading="lazy" decoding="async" /></span>
        <span className="pass-photo-name">{countryName(destination.country)}</span>
      </span>
      <span className="tile-stub">
        <span className="pass-paper" />
        <span aria-hidden="true" className="ticket-barcode hidden h-8 w-full sm:block" />
        <span className="inline-flex w-full items-center justify-center rounded-2xl bg-accent px-1.5 py-2 text-center text-sm leading-5 sm:rounded-full font-bold text-brand-900 sm:text-base">
          {t("ticketShowPrograms")}
        </span>
      </span>
    </Link>
  );

  const destinations = featured.length ? (
    <div className="grid w-full gap-4">
      {featured.map((destination, index) => destinationTicket(destination, reduceMotion ? undefined : { transform: `rotate(${(index - 1) * 1.4}deg)` }))}
    </div>
  ) : loadFailed ? (
    <div className="ticket-font mx-auto max-w-md text-center text-brand-900">
      <p className="text-lg font-semibold">{isRtl ? "ما قدرنا نحمّل الوجهات هلق. كل البرامج موجودة بصفحة وحدة." : "Destinations could not be loaded right now. Every program is on one page."}</p>
      <Link to="/programs" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-accent px-7 font-bold">{t("ticketShowPrograms")}</Link>
    </div>
  ) : null;

  const pass = (
    <BoardingPass
      countries={countries}
      selectedCountry={selectedCountry}
      onCountryChange={setSelectedCountryId}
      onTypingChange={setTyping}
      tear={reduceMotion ? undefined : { torn, photoClip, photo: shownImage || undefined, photoLabel: shownName, stubX, stubY, stubRotate }}
    />
  );

  // Reduced motion: every scene is shown at once, in place, with no animation.
  if (reduceMotion) {
    return (
      <section ref={sceneRef} className="relative isolate overflow-hidden bg-sky-100 py-12">
        {clouds}
        <div className="container-shell relative flex flex-col items-center gap-8">
          <h1 className={headingClass}>{t("heroTicketTitle")}</h1>
          {pass}
          {destinations ? (
            <div className="w-full max-w-3xl">
              <h2 className={`${headingClass} mb-6 mt-4`}>{t("heroTicketSwitch")}</h2>
              {destinations}
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section ref={sceneRef} className="scene-clip relative isolate -mt-20 h-[260svh] bg-sky-100">
      <div className="sticky top-0 flex h-[100svh] flex-col items-center justify-center gap-5 overflow-hidden pt-20 sm:gap-9">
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
          className="container-shell relative z-10 grid w-full grid-cols-1 grid-rows-1 place-items-center"
        >
          {/* Scene A — the live search pass, torn as the page scrolls */}
          <motion.div
            onFocusCapture={showForm}
            style={{
              y: passY,
              rotateX: tiltX,
              rotateY: tiltY,
              pointerEvents: passPointerEvents,
            }}
            className="col-start-1 row-start-1 flex w-full justify-center [perspective:1200px]"
          >
            <motion.div
              /* The pass leans 3° on a wide screen and only 1° once it is stacked. */
              initial={{ y: -520, rotate: 0 }}
              animate={{ y: 0, rotate: (isPhone ? 1 : 3) * (isRtl ? 1 : -1) }}
              transition={{ type: "spring", stiffness: 90, damping: 11, mass: 0.9 }}
              className="w-full max-w-4xl"
            >
              {pass}
            </motion.div>
          </motion.div>

          {/* Scene B — three destinations */}
          <motion.div
            style={{ y: switchY, pointerEvents: switchPointerEvents }}
            className="col-start-1 row-start-1 w-full max-w-3xl"
          >
            {destinations}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
