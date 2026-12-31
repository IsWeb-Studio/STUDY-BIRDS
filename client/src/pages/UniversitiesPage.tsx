import { SkyHeader } from "../components/site/SkyHeader";
import { Pager } from "../components/site/Pager";
import { useEffect, useMemo, useRef, useState } from "react";
import { ContentLoading } from '../components/ContentLoading';
import { useSearchParams } from "react-router-dom";
import { ArticleContentSection } from "../components/content/ArticleContentSection";
import { UniversityCard } from "../components/marketing/UniversityCard";
import { Seo } from "../components/seo/Seo";
import { universityService } from "../services/universityService";
import { contentService } from "../services/contentService";
import type { Country, PaginationMeta, University } from "../types";
import { useLanguage } from "../hooks/useLanguage";
import { seoText } from "../seo/site";
import { getDestinationImage } from "../utils/marketingVisuals";
import { getPaginatedItems, getPaginationMeta } from "../utils/pagination";

export const UniversitiesPage = () => {
  const { t, language, tv } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const universitiesSectionRef = useRef<HTMLDivElement | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(() => Number(searchParams.get("page") || 1));
  const selectedCountryId = searchParams.get("country") || "";
  const selectedCountry = useMemo(
    () => countries.find((country) => country._id === selectedCountryId),
    [countries, selectedCountryId]
  );
  const filterCountries = useMemo(
    () => countries.filter((country) => country._id),
    [countries]
  );

  const handleCountryFilter = (countryId: string) => {
    const nextParams = new URLSearchParams(searchParams);

    if (countryId) {
      nextParams.set("country", countryId);
    } else {
      nextParams.delete("country");
    }

    nextParams.delete("page");
    setSearchParams(nextParams);
  };

  const scrollToUniversitiesSection = () => {
    universitiesSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([
      universityService.getAll(
        selectedCountryId
          ? { country: selectedCountryId, page, limit: 12, paginate: true }
          : { page, limit: 12, paginate: true }
      ),
      contentService.getCountries(),
    ])
      .then(([universitiesData, countriesData]) => {
        if (!active) return;
        setUniversities(getPaginatedItems(universitiesData));
        setPagination(getPaginationMeta(universitiesData));
        setCountries(getPaginatedItems(countriesData));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, selectedCountryId]);

  useEffect(() => {
    setPage(1);
  }, [selectedCountryId]);

  return (
    <div>
      <Seo
        title={seoText(language, "International Universities", "جامعات دولية")}
        description={seoText(
          language,
          "Explore international universities, partner institutions, rankings, and tuition options for studying abroad.",
          "استكشف الجامعات الدولية والجامعات الشريكة والتصنيفات وخيارات الرسوم للدراسة بالخارج."
        )}
        keywords={[
          "international universities",
          "partner universities",
          "study abroad universities",
          "جامعات دولية",
          "جامعات شريكة",
        ]}
      />
      <SkyHeader
        title={selectedCountry ? tv(selectedCountry.name) : t("universitiesTitle")}
        body={selectedCountry ? selectedCountry.description || (language === "ar"
          ? `استعرض الجامعات المتاحة في ${tv(selectedCountry.name)} واختر الوجهة الأنسب لخطتك الدراسية.`
          : `Browse the universities available in ${tv(selectedCountry.name)} and choose the best fit for your study plan.`) : undefined}
        aside={selectedCountry ? <img src={getDestinationImage(selectedCountry.name, selectedCountry.heroImage)} alt="" className="max-h-80 w-full rounded-2xl object-cover" /> : undefined}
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
        {filterCountries.map((country) => {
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
      {selectedCountry?.visaNotes ? (
        <section className="mb-8">
          <h2>{language === "ar" ? "ملاحظات مهمة" : "Important notes"}</h2>
          <p className="mt-3 max-w-3xl whitespace-pre-line text-lg leading-9">{selectedCountry.visaNotes}</p>
          <button type="button" onClick={scrollToUniversitiesSection} className="button-quiet mt-5">{language === "ar" ? "عرض كل الجامعات" : "View all universities"}</button>
        </section>
      ) : null}
      {selectedCountry ? <ArticleContentSection article={selectedCountry} language={language} /> : null}
      {loading && <ContentLoading layout="cards" compact={universities.length > 0} />}
      <div ref={universitiesSectionRef} aria-busy={loading} className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {universities.map((university) => (
          <UniversityCard key={university._id} university={university} />
        ))}
      </div>
      {!loading && !universities.length ? (
        <div className="panel mt-8 p-8 text-sm text-slate-500">
          {language === "ar" ? "لا توجد جامعات مضافة لهذه الدولة حاليًا." : "No universities are available for this country yet."}
        </div>
      ) : null}
      {pagination ? <Pager pagination={pagination} loading={loading} onPage={setPage} /> : null}
    </div>
  );
};
