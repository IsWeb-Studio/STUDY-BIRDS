import { useEffect, useMemo, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { BRAND_LOGO_PATH, SITE_NAME } from "../seo/site";
import { useHeroVisible } from "../hooks/useHeroVisible";
import { useLanguage } from "../hooks/useLanguage";
import { useSiteSettings } from "../hooks/useSiteSettings";
import { contactService } from "../services/contactService";
import { getErrorMessage } from "../utils/errors";

type PromptFormState = {
  name: string;
  email: string;
  phone: string;
  specialization: string;
};

const STORAGE_KEY = "studyBirdsLeadPromptSeen";
const DELAY_MS = 10_000;

const emptyForm: PromptFormState = {
  name: "",
  email: "",
  phone: "",
  specialization: "",
};

export const LeadCapturePrompt = () => {
  const { language } = useLanguage();
  const location = useLocation();
  const siteSettings = useSiteSettings();
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState(false);
  const heroVisible = useHeroVisible();
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [form, setForm] = useState<PromptFormState>(emptyForm);

  const isArabic = language === "ar";
  const isEnabled = siteSettings.leadCapturePromptEnabled !== false;
  const isPublicPage = useMemo(() => {
    const path = location.pathname;

    return !(
      path.startsWith("/admin") ||
      path.startsWith("/student") ||
      path.startsWith("/partner") ||
      path.startsWith("/login") ||
      path.startsWith("/register") ||
      path.startsWith("/forgot-password")
    );
  }, [location.pathname]);

  useEffect(() => {
    if (!isEnabled) {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
      setOpen(false);
      return;
    }

    if (!isPublicPage) {
      setOpen(false);
      return;
    }

    if (typeof window === "undefined") {
      return;
    }

    if (window.sessionStorage.getItem(STORAGE_KEY) === "true") {
      return;
    }

    const timer = window.setTimeout(() => setDue(true), DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [isEnabled, isPublicPage]);

  // Its time has come, but it waits for the home ticket to scroll away and for typing to stop.
  useEffect(() => {
    if (!due || heroVisible || !isPublicPage) return;
    const tryOpen = () => {
      if (document.activeElement?.matches("input, select, textarea, [contenteditable]")) return false;
      setDue(false);
      setOpen(true);
      window.sessionStorage.setItem(STORAGE_KEY, "true");
      return true;
    };
    if (tryOpen()) return;
    const timer = window.setInterval(() => { if (tryOpen()) window.clearInterval(timer); }, 1500);
    return () => window.clearInterval(timer);
  }, [due, heroVisible, isPublicPage]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closePrompt(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const closePrompt = () => {
    setOpen(false);
    setErrorMessage("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSuccessMessage("");
    setErrorMessage("");

    if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || !form.specialization.trim()) {
      setErrorMessage(
        isArabic
          ? "\u064a\u0631\u062c\u0649 \u062a\u0639\u0628\u0626\u0629 \u0627\u0644\u0627\u0633\u0645 \u0648\u0627\u0644\u0628\u0631\u064a\u062f \u0627\u0644\u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a \u0648\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641 \u0648\u0627\u0644\u062a\u062e\u0635\u0635."
          : "Please fill in your name, email, phone number, and specialization."
      );
      return;
    }

    try {
      setSubmitting(true);
      await contactService.sendMessage({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        subject: isArabic
          ? `\u0637\u0644\u0628 \u062a\u0648\u0627\u0635\u0644 \u0633\u0631\u064a\u0639 - ${form.name.trim()}`
          : `Quick contact request - ${form.name.trim()}`,
        message: isArabic
          ? `\u062a\u0645 \u0625\u0631\u0633\u0627\u0644 \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u0645\u0646\u0628\u062b\u0642\u0629 \u062f\u0627\u062e\u0644 \u0627\u0644\u0645\u0648\u0642\u0639.\n\u0627\u0644\u062a\u062e\u0635\u0635: ${form.specialization.trim()}\n\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641: ${form.phone.trim()}`
          : `This request was submitted from the site popup.\nSpecialization: ${form.specialization.trim()}\nPhone: ${form.phone.trim()}`,
      });

      setSuccessMessage(
        isArabic
          ? "\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0628\u064a\u0627\u0646\u0627\u062a\u0643 \u0628\u0646\u062c\u0627\u062d. \u0633\u064a\u062a\u0648\u0627\u0635\u0644 \u0645\u0639\u0643 \u0627\u0644\u0641\u0631\u064a\u0642 \u0642\u0631\u064a\u0628\u064b\u0627."
          : "Your details were sent successfully. Our team will contact you soon."
      );
      setForm(emptyForm);
      window.setTimeout(() => setOpen(false), 1800);
    } catch (error) {
      setErrorMessage(
        getErrorMessage(
          error,
          isArabic
            ? "\u062a\u0639\u0630\u0631 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u0622\u0646. \u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649 \u0628\u0639\u062f \u0642\u0644\u064a\u0644."
            : "Unable to send your details right now. Please try again shortly."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isEnabled || !open) {
    return null;
  }

  const fields = [
    { key: "name", type: "text", autoComplete: "name", label: isArabic ? "الاسم" : "Name" },
    { key: "email", type: "email", autoComplete: "email", label: isArabic ? "البريد الإلكتروني" : "Email" },
    { key: "phone", type: "tel", autoComplete: "tel", label: isArabic ? "رقم الهاتف" : "Phone number" },
    { key: "specialization", type: "text", autoComplete: "off", label: isArabic ? "التخصص الذي تبحث عنه" : "Specialization you are looking for" },
  ] as const;

  return (
    <div className="site fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-brand-900/60 p-4" onPointerDown={(event) => { if (event.target === event.currentTarget) closePrompt(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="lead-title" onSubmit={handleSubmit} className="tile tile-tall !h-auto w-full max-w-md">
        <div className="tile-main p-6">
          <span aria-hidden="true" className="pass-paper" />
          <div className="flex items-start justify-between gap-4">
            <img src={BRAND_LOGO_PATH} alt={SITE_NAME} className="h-10 w-auto" />
            <button type="button" onClick={closePrompt} className="-m-2 grid h-11 w-11 place-items-center rounded-full text-brand-900 hover:bg-brand-50" aria-label={isArabic ? "إغلاق" : "Close"}><X className="h-5 w-5" /></button>
          </div>
          <h3 id="lead-title" className="mt-3 text-2xl font-bold leading-10 text-brand-900">
            {isArabic ? "سجل بياناتك ودع فريقنا يبدأ معك" : "Share your details and let our team guide you"}
          </h3>
          <div className="mt-4 grid gap-3">
            {fields.map((field) => (
              <label key={field.key} className="block text-base font-semibold text-brand-900">
                {field.label}
                <input type={field.type} autoComplete={field.autoComplete} value={form[field.key]} onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))} className="mt-1.5 w-full" />
              </label>
            ))}
          </div>
          {successMessage ? <p role="status" className="mt-4 font-semibold text-emerald-800">{successMessage}</p> : null}
          {errorMessage ? <p role="alert" className="mt-4 font-semibold text-rose-700">{errorMessage}</p> : null}
        </div>
        <div className="tile-stub">
          <span aria-hidden="true" className="pass-paper" />
          <span aria-hidden="true" className="ticket-barcode h-9 w-24" />
          <button type="submit" disabled={submitting} className="button-ticket grow">
            {submitting ? (isArabic ? "جارٍ الإرسال…" : "Sending…") : (isArabic ? "سجل الآن" : "Register now")}
          </button>
        </div>
      </form>
    </div>
  );
};
