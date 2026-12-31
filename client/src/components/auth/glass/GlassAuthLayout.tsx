import { Suspense, createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useLanguage } from "../../../hooks/useLanguage";
import { GlassRain } from "./glassRain";

const PHOTO = "/design/graduates.webp";
/** Wiped by hand when the page opens, before anything is typed. */
const FIRST_WIPE = 0.3;
const INTRO_MS = 1150;

type Glass = {
  /** How far the form has been filled in, 0 to 1. The more is written, the clearer the glass. */
  progress: (done: number) => void;
  /** Something was refused: the fog rolls back in and the rain gets heavier. */
  refog: () => void;
  /** Signed in: the rain stops, the form leaves and `title` stands over the clear photo. */
  succeed: (title: string) => void;
};

const GlassContext = createContext<Glass>({ progress: () => undefined, refog: () => undefined, succeed: () => undefined });
export const useGlass = () => useContext(GlassContext);

/**
 * One rainy window behind every account page. It is a layout route, so moving between
 * signing in, registering and resetting a password never rebuilds the scene.
 */
export const GlassAuthLayout = () => {
  const { language } = useLanguage(), rtl = language === "ar", { pathname } = useLocation();
  const canvas = useRef<HTMLCanvasElement>(null), rain = useRef<GlassRain | null>(null), written = useRef(0), ready = useRef(false);
  const [title, setTitle] = useState(""), [live, setLive] = useState(false);
  const direction = useRef(rtl); direction.current = rtl;

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, photo = new Image(); let gone = false, intro = 0;
    photo.onload = () => {
      if (gone || !canvas.current) return;
      // Without WebGL2 the photo under a pale wash stays, and the forms work the same.
      try { rain.current = new GlassRain(canvas.current, photo, { rtl: direction.current, calm }); } catch { return; }
      setLive(true); intro = window.setTimeout(() => { ready.current = true; rain.current?.setReveal(FIRST_WIPE + written.current * 0.6); }, calm ? 0 : INTRO_MS);
    };
    photo.src = PHOTO;
    return () => { gone = true; clearTimeout(intro); rain.current?.destroy(); rain.current = null; ready.current = false; };
  }, []);

  useEffect(() => { rain.current?.setDirection(rtl); }, [rtl]);

  const glass = useMemo<Glass>(() => ({
    progress: (done) => { written.current = Math.max(0, Math.min(1, done)); if (ready.current) rain.current?.setReveal(FIRST_WIPE + written.current * 0.6); },
    refog: () => { rain.current?.refog(); },
    succeed: (text) => { setTitle(text); rain.current?.clearAll(); },
  }), []);

  useEffect(() => { glass.progress(0); window.scrollTo({ top: 0 }); }, [glass, pathname]);

  const wipe = (event: React.PointerEvent<HTMLCanvasElement>) => { const box = event.currentTarget.getBoundingClientRect(); rain.current?.wipeAt(event.clientX - box.left, event.clientY - box.top); };

  return (
    <GlassContext.Provider value={glass}>
      <section className={`glass-scene ${title ? "glass-scene-done" : ""}`}>
        <div className="glass-pane" aria-hidden="true">
          <img src={PHOTO} alt="" {...{ fetchpriority: "high" }} />
          <canvas ref={canvas} onPointerMove={wipe} className={live ? "" : "invisible"} />
        </div>
        <div className="container-shell glass-shell">
          <div className="glass-form">
            <Suspense fallback={<p className="glass-hint">{rtl ? "جارٍ التحميل…" : "Loading…"}</p>}><Outlet /></Suspense>
          </div>
        </div>
        {title ? <p role="status" className="glass-title">{title}</p> : null}
      </section>
    </GlassContext.Provider>
  );
};
