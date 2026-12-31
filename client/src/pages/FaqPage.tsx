import { SkyHeader } from "../components/site/SkyHeader";
import { Questions } from "../components/site/Questions";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { contentService } from "../services/contentService";
import type { Country, Faq } from "../types";
import { useLanguage } from "../hooks/useLanguage";
import { SITE_NAME, seoText } from "../seo/site";
import { getPaginatedItems } from "../utils/pagination";

export const FaqPage = () => {
  const { t, language, tv } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const selectedCountryId = searchParams.get("country") || "";
  const selectedCountry = useMemo(
    () => countries.find((country) => country._id === selectedCountryId),
    [countries, selectedCountryId]
  );

  useEffect(() => {
    Promise.all([
      contentService.getFaqs({ paginate: false, ...(selectedCountryId ? { country: selectedCountryId } : {}) }),
      contentService.getCountries(),
    ]).then(([faqsData, countriesData]) => {
      setFaqs(getPaginatedItems(faqsData));
      setCountries(getPaginatedItems(countriesData));
    });
  }, [selectedCountryId]);

  const handleCountryFilter = (countryId: string) => {
    const nextParams = new URLSearchParams(searchParams);

    if (countryId) {
      nextParams.set("country", countryId);
    } else {
      nextParams.delete("country");
    }

    setSearchParams(nextParams);
    setOpenFaqId(null);
  };

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, `FAQ | ${SITE_NAME}`, `الأسئلة الشائعة | ${SITE_NAME}`)}
        description={seoText(
          language,
          `Read the most common questions and answers about studying abroad with ${SITE_NAME}.`,
          `تصفح أكثر الأسئلة الشائعة وإجاباتها حول الدراسة بالخارج مع ${SITE_NAME}.`
        )}
      />

      <SkyHeader title={t("faqTitle")} body={t("faqBody")}>
        <div className="pills">
          <button
            type="button"
            onClick={() => handleCountryFilter("")}
            className={`pill ${
              !selectedCountryId
                ? "pill-on"
                : ""
            }`}
          >
            {t("allCountries")}
          </button>
          {countries.map((country) => {
            const isActive = selectedCountryId === country._id;

            return (
              <button
                key={country._id}
                type="button"
                onClick={() => handleCountryFilter(country._id)}
                className={`pill ${
                  isActive
                    ? "pill-on"
                    : ""
                }`}
              >
                {tv(country.name)}
              </button>
            );
          })}
        </div>
        {selectedCountry ? (
          <p className="mt-4 text-sm font-semibold text-slate-600">
            {language === "ar" ? `عرض الأسئلة الشائعة الخاصة بـ ${tv(selectedCountry.name)}` : `Showing FAQs for ${tv(selectedCountry.name)}`}
          </p>
        ) : null}
      </SkyHeader>

      <Questions faqs={faqs} openId={openFaqId} onToggle={(id) => setOpenFaqId((current) => (current === id ? null : id))} />
      {!faqs.length ? (
        <div className="panel p-8 text-sm text-slate-500">
          {language === "ar" ? "لا توجد أسئلة شائعة لهذه الدولة حاليًا." : "No FAQs are available for this country yet."}
        </div>
      ) : null}
    </div>
  );
};
