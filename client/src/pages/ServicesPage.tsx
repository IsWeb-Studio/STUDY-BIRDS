import { SkyBand, SkyHeader } from "../components/site/SkyHeader";
import { TicketCard } from "../components/site/TicketCard";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { SITE_NAME, seoText } from "../seo/site";
import { contentService } from "../services/contentService";
import type { Country, OurService } from "../types";
import { getErrorMessage } from "../utils/errors";
import { getPaginatedItems } from "../utils/pagination";
import { repairMojibake } from "../utils/textCodec";

export const ServicesPage = () => {
  const { language, t, tv } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [services, setServices] = useState<OurService[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const selectedCountryId = searchParams.get("country") || "";
  const selectedCountry = useMemo(
    () => countries.find((country) => country._id === selectedCountryId),
    [countries, selectedCountryId]
  );
  const normalizedServices = useMemo(
    () =>
      services.map((service) => ({
        ...service,
        title: repairMojibake(service.title),
        detailTitle: repairMojibake(service.detailTitle),
        detailBody: repairMojibake(service.detailBody),
      })),
    [services]
  );

  useEffect(() => {
    const loadServices = async () => {
      setLoading(true);
      setError("");

      try {
        const [servicesData, countriesData] = await Promise.all([
          contentService.getOurServices({
            page: 1,
            limit: 12,
            paginate: true,
            featuredOnly: true,
            ...(selectedCountryId ? { country: selectedCountryId } : {}),
          }),
          contentService.getCountries(),
        ]);

        setServices(getPaginatedItems(servicesData).filter((service) => service.featured !== false));
        setCountries(getPaginatedItems(countriesData));
      } catch (loadError) {
        setError(
          getErrorMessage(
            loadError,
            language === "ar" ? "تعذر تحميل الخدمات حاليًا." : "Unable to load the services right now."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    loadServices();
  }, [language, selectedCountryId]);

  const handleCountryFilter = (countryId: string) => {
    const nextParams = new URLSearchParams(searchParams);

    if (countryId) {
      nextParams.set("country", countryId);
    } else {
      nextParams.delete("country");
    }

    setSearchParams(nextParams);
  };

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, "Our Services", "خدماتنا")}
        description={seoText(
          language,
          `Discover the student services offered by ${SITE_NAME}, from planning and application support to guidance through each study abroad step.`,
          `تعرّف على الخدمات التي يقدمها ${SITE_NAME} للطلاب، من التخطيط والتقديم وحتى المتابعة في كل خطوة من رحلة الدراسة بالخارج.`
        )}
        keywords={["student services", "study abroad support", "our services", "خدماتنا", "خدمات الطلاب"]}
        canonicalPath="/services"
      />

      <SkyHeader
        title={t("servicesTitle")}
        body={language === "ar" ? "تخطيط، تقديم، ومتابعة في مسار واحد. اختر دولة لترى الخدمات المتوفرة لها." : "Planning, applications, and follow-up in one flow. Pick a country to see the services available for it."}
      >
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
      </SkyHeader>

      {selectedCountry ? (
        <p className="text-sm font-semibold text-slate-600">
          {language === "ar" ? `عرض الخدمات الخاصة بـ ${tv(selectedCountry.name)}` : `Showing services for ${tv(selectedCountry.name)}`}
        </p>
      ) : null}

      {loading ? <div className="panel p-8 text-sm text-slate-500">{language === "ar" ? "جارٍ تحميل الخدمات..." : "Loading services..."}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

      {!loading && !error && normalizedServices.length === 0 ? (
        <div className="panel p-10 text-center">
          <h2 className="text-2xl font-semibold text-slate-900">
            {selectedCountryId
              ? language === "ar"
                ? "لا توجد خدمات منشورة لهذه الدولة حاليًا"
                : "No services are published for this country yet"
              : language === "ar"
                ? "لا توجد خدمات منشورة حاليًا"
                : "No services are published yet"}
          </h2>
          <p className="mt-3 text-slate-600">
            {language === "ar"
              ? "بمجرد إضافة خدمات من لوحة التحكم ستظهر هنا تلقائيًا."
              : "As soon as services are added from the dashboard, they will appear here automatically."}
          </p>
        </div>
      ) : null}

      <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {normalizedServices.map((service) => (
          <TicketCard
            key={service._id}
            to={`/services/${service.slug || service._id}`}
            image={service.image ? getApiAssetUrl(service.image) : ""}
            whole
            title={service.title}
            action={language === "ar" ? "عرض التفاصيل" : "View details"}
          />
        ))}
      </section>

      <SkyBand
        title={language === "ar" ? "هل تريد معرفة الخدمة الأنسب لخطتك الدراسية؟" : "Want help choosing the right service for your study plan?"}
        body={language === "ar"
          ? "يمكنك التواصل معنا لنساعدك في اختيار المسار المناسب بحسب الدولة، الجامعة، والبرنامج الذي تستهدفه."
          : "Talk to us and we will help you choose the right path based on your destination, university, and program goals."}
      >
        <Link to="/contact" className="button-ticket !min-h-14 !px-9 !text-lg">{t("contact")}</Link>
      </SkyBand>
    </div>
  );
};
