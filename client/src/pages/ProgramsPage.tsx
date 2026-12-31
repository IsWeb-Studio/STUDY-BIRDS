import { SkyHeader } from "../components/site/SkyHeader";
import { Pager } from "../components/site/Pager";
import { useEffect, useMemo, useState } from "react";
import { ContentLoading } from '../components/ContentLoading';
import { useSearchParams } from "react-router-dom";
import { ProgramCard } from "../components/marketing/ProgramCard";
import { SearchFilter } from "../components/marketing/SearchFilter";
import { normalizeProgramDegreeFilter } from "../constants/programOptions";
import { EmptyState } from "../components/EmptyState";
import { Seo } from "../components/seo/Seo";
import { programService } from "../services/programService";
import { universityService } from "../services/universityService";
import { contentService } from "../services/contentService";
import type { Country, Program, StudyField, University } from "../types";
import { useLanguage } from "../hooks/useLanguage";
import { universityName } from "../utils/localizedContent";
import { useContentTranslation } from "../hooks/useContentTranslation";
import { seoText } from "../seo/site";
import { getApiAssetUrl } from "../lib/api";
import { getPaginatedItems, getPaginationMeta } from "../utils/pagination";
import type { PaginationMeta } from "../types";

export const ProgramsPage = () => {
  const { t, language, tv } = useLanguage();
  const tr = useContentTranslation(language);
  const [searchParams] = useSearchParams();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [programPagination, setProgramPagination] = useState<PaginationMeta | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [studyFields, setStudyFields] = useState<StudyField[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState(() => searchParams.get("keyword") || "");
  const [page, setPage] = useState(() => Number(searchParams.get("page") || 1));
  const [filters, setFilters] = useState<Record<string, string>>(() => ({
    country: searchParams.get("country") || "",
    university: searchParams.get("university") || "",
    degreeLevel: normalizeProgramDegreeFilter(searchParams.get("degreeLevel") || ""),
    language: searchParams.get("language") || "",
    fieldOfStudy: searchParams.get("fieldOfStudy") || "",
    tuitionMin: searchParams.get("tuitionMin") || "",
    tuitionMax: searchParams.get("tuitionMax") || "",
    sortBy: searchParams.get("sortBy") || "",
  }));
  const selectedStudyField = useMemo(
    () => studyFields.find((studyField) => studyField.name === filters.fieldOfStudy),
    [filters.fieldOfStudy, studyFields]
  );
  const selectedUniversityName = useMemo(
    () => universityName(language, universities.find((university) => university._id === filters.university), tr) || "",
    [filters.university, universities, language, tr]
  );

  useEffect(() => {
    Promise.all([
      contentService.getCountries(),
      universityService.getAll(),
      contentService.getStudyFields(),
    ]).then(([countryData, universityData, studyFieldData]) => {
      setCountries(getPaginatedItems(countryData));
      setUniversities(getPaginatedItems(universityData));
      setStudyFields(getPaginatedItems(studyFieldData));
    });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = { keyword, ...filters, page, limit: 12, paginate: true };
    programService.getAll(params).then((response) => {
      if (!active) return;
      setPrograms(getPaginatedItems(response));
      setProgramPagination(getPaginationMeta(response));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [keyword, filters, page]);

  useEffect(() => {
    setPage(1);
  }, [keyword, filters]);

  useEffect(() => {
    if (!filters.university) {
      return;
    }

    const selectedUniversity = universities.find((university) => university._id === filters.university);
    if (filters.country && selectedUniversity?.country?._id !== filters.country) {
      setFilters((current) => ({ ...current, university: "" }));
    }
  }, [filters.country, filters.university, universities]);

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, "Study Abroad Programs", "برامج الدراسة بالخارج")}
        description={seoText(
          language,
          "Browse study abroad programs, compare tuition, degree levels, and admission requirements in English and Arabic.",
          "تصفح برامج الدراسة بالخارج وقارن الرسوم والدرجات العلمية ومتطلبات القبول بالعربية والإنجليزية."
        )}
        keywords={[
          "study abroad programs",
          "international degree programs",
          "university admissions",
          "برامج دولية",
          "برامج جامعية",
        ]}
      />
      <SkyHeader
        title={selectedStudyField ? tv(selectedStudyField.name) : t("searchProgramsTitle")}
        body={selectedStudyField ? selectedStudyField.description || (language === "ar"
          ? `استعرض البرامج المتاحة في تخصص ${tv(selectedStudyField.name)} وقارن بين الجامعات والرسوم قبل اختيار البرنامج المناسب.`
          : `Browse the programs available in ${tv(selectedStudyField.name)} and compare universities and tuition before choosing the best fit.`) : undefined}
        aside={selectedStudyField?.image ? <img src={getApiAssetUrl(selectedStudyField.image)} alt="" className="max-h-72 w-full rounded-2xl object-cover" /> : undefined}
      />
      <SearchFilter
        keyword={keyword}
        filters={filters}
        countries={countries}
        universities={universities}
        studyFields={studyFields}
        selectedUniversityName={selectedUniversityName}
        onKeywordChange={setKeyword}
        onFilterChange={(key, value) => setFilters((current) => ({ ...current, [key]: value }))}
        onUniversitySelect={(universityId) => setFilters((current) => ({ ...current, university: universityId }))}
      />
      {loading && <ContentLoading compact={programs.length > 0} />}
      {programs.length ? (
        <div className="space-y-5" aria-busy={loading}>
          {programs.map((program) => (
            <ProgramCard key={program._id} program={program} />
          ))}
        </div>
      ) : !loading ? (
        <EmptyState title={t("noPrograms")} description={t("noProgramsDescription")} />
      ) : null}
      {programPagination ? <Pager pagination={programPagination} loading={loading} onPage={setPage} /> : null}
    </div>
  );
};
