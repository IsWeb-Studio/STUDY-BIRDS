import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "../../hooks/useLanguage";

type RailProps = { title: ReactNode; body?: ReactNode; filters?: ReactNode; children: ReactNode; narrow?: boolean };

/** A titled row that scrolls sideways. The arrows show only when there is more than fits. */
export const Rail = ({ title, body, filters, children, narrow }: RailProps) => {
  const { language } = useLanguage(), ar = language === "ar", rail = useRef<HTMLDivElement>(null), [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const element = rail.current; if (!element) return;
    const measure = () => setScrolls(element.scrollWidth > element.clientWidth + 8); measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure); observer.observe(element); return () => observer.disconnect();
  }, [children]);
  const move = (side: -1 | 1) => rail.current?.scrollBy({ left: side * rail.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "grid h-12 w-12 place-items-center rounded-full border border-slate-300 bg-white text-brand-900 transition hover:border-brand-900";
  return (
    <section>
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0"><h2>{title}</h2>{body ? <p className="mt-2 max-w-2xl text-lg leading-8 text-slate-700">{body}</p> : null}</div>
        {scrolls ? (
          <div dir="ltr" className="hidden shrink-0 gap-2 sm:flex">
            <button type="button" className={arrow} onClick={() => move(-1)} aria-label={ar ? "مرّر لليسار" : "Scroll left"}><ArrowLeft size={20} /></button>
            <button type="button" className={arrow} onClick={() => move(1)} aria-label={ar ? "مرّر لليمين" : "Scroll right"}><ArrowRight size={20} /></button>
          </div>
        ) : null}
      </div>
      {filters ? <div className="pills mt-5">{filters}</div> : null}
      <div ref={rail} className={`rail ${narrow ? "rail-narrow" : ""}`}>{children}</div>
    </section>
  );
};
