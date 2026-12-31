import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useLanguage } from "../../hooks/useLanguage";
import { contentService } from "../../services/contentService";
import { formatCurrency } from "../../utils/format";
import { getPaginatedItems } from "../../utils/pagination";
import type { Country, StudyField } from "../../types";
import {
  buildProgramsSearchUrl,
  filterStudyFieldSuggestions,
  TUITION_STEPS,
} from "./boardingPassSearch";

const STUB_WIDTH = 190;
const STUB_HEIGHT = 92;

type BoardingPassProps = {
  countries: Country[];
  selectedCountry?: Country;
  onCountryChange: (countryId: string) => void;
  /** Set while the visitor is typing, so the parent can pause the pointer tilt. */
  onTypingChange?: (typing: boolean) => void;
};

export const BoardingPass = ({
  countries,
  selectedCountry,
  onCountryChange,
  onTypingChange,
}: BoardingPassProps) => {
  const { t, language, tv } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const isRtl = language === "ar";

  const [subject, setSubject] = useState("");
  const [tuitionMax, setTuitionMax] = useState("");
  const [studyFields, setStudyFields] = useState<StudyField[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [tearing, setTearing] = useState(false);

  const studyFieldsRequested = useRef(false);
  const subjectWrapperRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const countryName = (country?: Country) =>
    country ? (isRtl && country.nameAr ? country.nameAr : tv(country.name)) : "";

  const destinationLabel = countryName(selectedCountry) || t("ticketToEmpty");
  const seatLabel = user?.name?.trim().split(/\s+/)[0] || t("ticketSeatYours");

  const suggestions = useMemo(
    () => filterStudyFieldSuggestions(studyFields, subject),
    [studyFields, subject]
  );

  /** Over a thousand fields come back, so this waits for the first focus. */
  const loadStudyFields = () => {
    if (studyFieldsRequested.current) {
      return;
    }

    studyFieldsRequested.current = true;
    contentService
      .getStudyFields()
      .then((data) => setStudyFields(getPaginatedItems(data)))
      .catch(() => {
        // Keyword search still works without the list.
      });
  };

  useEffect(() => {
    if (!suggestionsOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!subjectWrapperRef.current?.contains(event.target as Node)) {
        setSuggestionsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [suggestionsOpen]);

  const submitSearch = () => {
    const target = buildProgramsSearchUrl(
      { subject, countryId: selectedCountry?._id || "", tuitionMax },
      studyFields
    );

    if (reduceMotion) {
      navigate(target);
      return;
    }

    // The stub tears while the route change is already on its way.
    setTearing(true);
    window.setTimeout(() => navigate(target), 450);
  };

  const handleSubjectKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!suggestionsOpen || !suggestions.length) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSuggestionsOpen(true);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestion((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
    } else if (event.key === "Enter" && activeSuggestion >= 0) {
      event.preventDefault();
      setSubject(suggestions[activeSuggestion].name);
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
    } else if (event.key === "Escape") {
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
    }
  };

  const fieldLabelClass = "block text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400";
  const notchStyle = {
    "--notch-x": isRtl ? `${STUB_WIDTH}px` : `calc(100% - ${STUB_WIDTH}px)`,
    "--notch-y": `calc(100% - ${STUB_HEIGHT}px)`,
  } as React.CSSProperties;

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        submitSearch();
      }}
      className="ticket-font w-full max-w-[min(100%,58rem)]"
      aria-label={t("ticketBoardingPass")}
    >
      <div
        className="ticket-notched flex flex-col overflow-hidden rounded-[1.6rem] bg-white shadow-[0_30px_80px_rgba(10,25,49,0.28)] sm:flex-row"
        style={notchStyle}
      >
        {/* ---------- Main part ---------- */}
        <div className="order-1 min-w-0 flex-1 p-4 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-accent-700 sm:text-sm">
              {t("ticketBoardingPass")}
            </span>
            <img
              src="/design/logo-mark.webp"
              alt=""
              aria-hidden="true"
              width={34}
              height={34}
              className="h-7 w-auto sm:h-8"
            />
          </div>

          {/* From → destination */}
          <div className="mt-3 flex items-center gap-3 sm:mt-6 sm:gap-4">
            <span className="shrink-0 text-xl font-bold text-brand-900 sm:text-3xl">{t("ticketFrom")}</span>
            <span aria-hidden="true" className="ticket-route-dots h-3 min-w-6 flex-1" />

            <div className="relative shrink-0 rounded-xl focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={destinationLabel}
                  aria-hidden="true"
                  initial={reduceMotion ? false : { rotateX: -88, opacity: 0 }}
                  animate={{ rotateX: 0, opacity: 1 }}
                  exit={reduceMotion ? undefined : { rotateX: 88, opacity: 0 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                  style={{ transformOrigin: "center top", display: "block" }}
                  className="whitespace-nowrap text-xl font-bold text-brand-900 sm:text-3xl"
                >
                  {destinationLabel}
                </motion.span>
              </AnimatePresence>
              <span
                aria-hidden="true"
                className="mt-1 block h-px w-full bg-slate-200"
              />
              <select
                value={selectedCountry?._id || ""}
                onChange={(event) => onCountryChange(event.target.value)}
                aria-label={t("ticketDestination")}
                className="ticket-field absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                <option value="">{t("ticketToEmpty")}</option>
                {countries.map((country) => (
                  <option key={country._id} value={country._id}>
                    {countryName(country)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Subject / budget / seat */}
          <div className="mt-3 grid gap-2 sm:mt-7 sm:grid-cols-3 sm:gap-4">
            <div ref={subjectWrapperRef} className="relative min-w-0">
              <label className={fieldLabelClass} htmlFor={`${listboxId}-subject`}>
                {t("ticketSubject")}
              </label>
              <input
                id={`${listboxId}-subject`}
                type="text"
                role="combobox"
                aria-expanded={suggestionsOpen}
                aria-controls={listboxId}
                aria-autocomplete="list"
                autoComplete="off"
                placeholder={t("ticketSubjectPlaceholder")}
                value={subject}
                onFocus={() => {
                  loadStudyFields();
                  setSuggestionsOpen(true);
                  onTypingChange?.(true);
                }}
                onBlur={() => onTypingChange?.(false)}
                onChange={(event) => {
                  setSubject(event.target.value);
                  setSuggestionsOpen(true);
                  setActiveSuggestion(-1);
                }}
                onKeyDown={handleSubjectKeyDown}
                className="ticket-field mt-1 w-full border-0 border-b-2 border-slate-200 bg-transparent pb-1 font-semibold text-brand-900 outline-none transition focus:border-accent"
              />
              {suggestionsOpen && suggestions.length ? (
                <ul
                  id={listboxId}
                  role="listbox"
                  className="absolute inset-x-0 top-full z-30 mt-2 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 text-start shadow-xl"
                >
                  {suggestions.map((studyField, index) => (
                    <li key={studyField._id} role="option" aria-selected={index === activeSuggestion}>
                      <button
                        type="button"
                        onClick={() => {
                          setSubject(studyField.name);
                          setSuggestionsOpen(false);
                          setActiveSuggestion(-1);
                        }}
                        className={`block w-full px-3 py-2 text-start text-sm ${
                          index === activeSuggestion ? "bg-brand-50 text-brand-700" : "text-slate-700"
                        } hover:bg-slate-50`}
                      >
                        {tv(studyField.name)}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="relative min-w-0">
              <label className={fieldLabelClass} htmlFor={`${listboxId}-budget`}>
                {t("ticketBudget")}
              </label>
              <div className="relative">
                <select
                  id={`${listboxId}-budget`}
                  value={tuitionMax}
                  onChange={(event) => setTuitionMax(event.target.value)}
                  className="ticket-field mt-1 w-full appearance-none border-0 border-b-2 border-slate-200 bg-transparent pb-1 pe-6 font-semibold text-brand-900 outline-none transition focus:border-accent"
                >
                  <option value="">{t("ticketBudgetAny")}</option>
                  {TUITION_STEPS.map((step) => (
                    <option key={step} value={String(step)}>
                      {`${t("ticketBudgetUpTo")} ${formatCurrency(step)}`}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-2 end-0 h-4 w-4 text-slate-400"
                />
              </div>
            </div>

            <div className="min-w-0">
              <span className={fieldLabelClass}>{t("ticketSeat")}</span>
              <p className="ticket-field mt-1 flex items-end truncate pb-1 font-semibold text-brand-900">
                {seatLabel}
              </p>
            </div>
          </div>
        </div>

        {/* ---------- Perforation ---------- */}
        <div
          aria-hidden="true"
          className="ticket-perforation order-2 h-px w-full shrink-0 sm:h-auto sm:w-px"
        />

        {/* ---------- Stub ---------- */}
        <motion.div
          animate={tearing ? { x: isRtl ? -40 : 40, rotate: isRtl ? -8 : 8, opacity: 0 } : {}}
          transition={{ duration: 0.45, ease: "easeIn" }}
          className="order-3 flex shrink-0 items-center justify-between gap-4 p-4 sm:w-[190px] sm:flex-col sm:justify-center sm:gap-4 sm:p-5"
        >
          <p className="truncate text-sm font-bold text-brand-900 sm:text-base">{destinationLabel}</p>
          <span
            aria-hidden="true"
            className="ticket-barcode hidden h-12 w-full rounded-sm sm:block"
          />
          <button
            type="submit"
            className="ticket-field inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-accent px-4 text-[15px] font-bold leading-tight text-brand-900 transition hover:bg-accent-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-900 sm:w-full"
          >
            {t("ticketShowPrograms")}
          </button>
        </motion.div>
      </div>
    </form>
  );
};
