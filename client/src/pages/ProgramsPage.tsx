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
import type { Country, Program, StudyField, University, ProgramFilterOptions } from "../types";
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
  const [taxonomy,setTaxonomy] = useState<ProgramFilterOptions>();
  const [error,setError] = useState('');
  const [optionsError,setOptionsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState(() => searchParams.get("keyword") || "");
  const [page, setPage] = useState(() => Number(searchParams.get("page") || 1));
  const [filters, setFilters] = useState<Record<string, string>>(() => ({
    mainCategory: searchParams.get('mainCategory') || '',
    programTitle: searchParams.get('programTitle') || '',
    country: searchParams.get("country") || "",
    university: searchParams.get("university") || "",
    degreeLevel: normalizeProgramDegreeFilter(searchParams.get("degreeLevel") || ""),
    language: searchParams.get("language") || "",
    fieldOfStudy: searchParams.get("fieldOfStudy") || "",
    tuitionMin: searchParams.get("tuitionMin") || "",
    tuitionMax: searchParams.get("tuitionMax") || "",
    sortBy: searchParams.get("sortBy") || "",
  }));
  const changeFilter = (key:string,value:string) => setFilters(current=>({
    ...current,[key]:value,
    ...(['country','university','degreeLevel','language','mainCategory','fieldOfStudy'].includes(key) ? {programTitle:''} : {}),
    ...(key === 'mainCategory' ? {fieldOfStudy:''} : {}),
    ...(key === 'country' ? {university:''} : {}),
  }));
  const visibleStudyFields = useMemo(()=>taxonomy
    ? taxonomy.fields.filter(row=>!filters.mainCategory || row.categoryKey === filters.mainCategory).map(row=>({_id:row.name,name:row.name}))
    : [...new Map(studyFields.map(row=>[row.name,row])).values()], [taxonomy,filters.mainCategory,studyFields]);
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
    }).catch(()=>setError(language === "ar" ? "تعذر تحميل خيارات البحث. أعد المحاولة." : "Unable to load search options. Please retry."));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    const params = { keyword, ...filters, page, limit: 12, paginate: true };
    programService.getAll(params).then((response) => {
      if (!active) return;
      setPrograms(getPaginatedItems(response));
      setProgramPagination(getPaginationMeta(response));
    }).catch(()=>{if(active) setError(language === 'ar' ? 'تعذر تحميل البرامج. أعد المحاولة.' : 'Unable to load programs. Please retry.');}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [keyword, filters, page]);

  const optionsQuery = JSON.stringify(Object.fromEntries(Object.entries(filters).filter(([key])=>!['programTitle','sortBy'].includes(key))));
  useEffect(()=>{
    const controller = new AbortController();
    const timer = window.setTimeout(()=>{
      programService.getFilterOptions(JSON.parse(optionsQuery),controller.signal).then(data=>{
        if (!controller.signal.aborted) {setTaxonomy(data);setOptionsError(false);}
      }).catch(()=>{if(!controller.signal.aborted)setOptionsError(true);});
    },200);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[optionsQuery]);
  useEffect(() => {
    setPage(1);
  }, [keyword, filters]);

  useEffect(() => {
    if (!filters.university || !universities.length) {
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
        studyFields={visibleStudyFields}
        taxonomy={taxonomy}
        selectedUniversityName={selectedUniversityName}
        onKeywordChange={setKeyword}
        onFilterChange={changeFilter}
        onUniversitySelect={(universityId) => changeFilter("university",universityId)}
      />
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{error}</p>}
      {optionsError && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-800">{language === 'ar' ? 'تعذر تحميل قوائم المجالات والبرامج. حدّث الصفحة لإعادة المحاولة.' : 'Unable to load field and program options. Refresh to retry.'}</p>}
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
