import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { Country, StudyField, University, ProgramFilterOptions } from "../../types";
import { useLanguage } from "../../hooks/useLanguage";
import { useContentTranslation } from "../../hooks/useContentTranslation";
import { universityName } from "../../utils/localizedContent";
import {SearchableSelect} from "../SearchableSelect";
import { PriceRangeFilter } from "./PriceRangeFilter";
import {
  PROGRAM_DEGREE_FILTERS,
  PROGRAM_LANGUAGES,
} from "../../constants/programOptions";

interface SearchFilterProps {
  keyword: string;
  filters: Record<string, string>;
  countries: Country[];
  universities: University[];
  studyFields: StudyField[];
  taxonomy?: ProgramFilterOptions;
  selectedUniversityName: string;
  onKeywordChange: (value: string) => void;
  onFilterChange: (key: string, value: string) => void;
  onUniversitySelect: (universityId: string) => void;
}

export const SearchFilter = ({
  keyword,
  filters,
  countries,
  universities,
  studyFields,
  taxonomy,
  selectedUniversityName,
  onKeywordChange,
  onFilterChange,
  onUniversitySelect,
}: SearchFilterProps) => {
  const { t, tv, language } = useLanguage();
  const tr = useContentTranslation(language);
  const [universityQuery, setUniversityQuery] = useState(selectedUniversityName);
  const [isUniversityMenuOpen, setIsUniversityMenuOpen] = useState(false);

  useEffect(() => {
    setUniversityQuery(selectedUniversityName);
  }, [selectedUniversityName]);

  const visibleUniversities = useMemo(() => {
    const normalizedQuery = universityQuery.trim().toLowerCase();

    return universities.filter((university) => {
      const matchesCountry = !filters.country || university.country?._id === filters.country;
      const matchesQuery = !normalizedQuery || (university.name.toLowerCase().includes(normalizedQuery) || (university.nameEn || "").toLowerCase().includes(normalizedQuery));
      return matchesCountry && matchesQuery;
    });
  }, [filters.country, universities, universityQuery]);

  return (
    <div className="program-search-filter grid w-full min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.85fr_1fr]">
      <input
        aria-label={t("searchKeyword")}
        value={keyword}
        onChange={(event) => onKeywordChange(event.target.value)}
        placeholder={t("searchKeyword")}
        className="rounded-2xl border border-slate-200 px-4 py-3 outline-none ring-brand-300 focus:ring"
      />
      <select
        aria-label={t("allCountries")}
        value={filters.country}
        onChange={(event) => onFilterChange("country", event.target.value)}
        className="rounded-2xl border border-slate-200 px-4 py-3"
      >
        <option value="">{t("allCountries")}</option>
        {countries.map((country) => (
          <option key={country._id} value={country._id}>
            {tv(country.name)}
          </option>
        ))}
      </select>
      <select
        aria-label={t("allDegreeLevels")}
        value={filters.degreeLevel}
        onChange={(event) => onFilterChange("degreeLevel", event.target.value)}
        className="rounded-2xl border border-slate-200 px-4 py-3"
      >
        <option value="">{t("allDegreeLevels")}</option>
        {PROGRAM_DEGREE_FILTERS.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.translationKey)}
          </option>
        ))}
      </select>
      <div className="relative min-w-0">
        <Search className="pointer-events-none absolute inset-y-0 start-4 my-auto h-4 w-4 text-slate-400" />
        <input
          value={universityQuery}
          onChange={(event) => {
            const value = event.target.value;
            setUniversityQuery(value);
            setIsUniversityMenuOpen(true);

            if (!value.trim()) {
              onUniversitySelect("");
            }
          }}
          onFocus={() => setIsUniversityMenuOpen(true)}
          onBlur={() => {
            window.setTimeout(() => {
              setIsUniversityMenuOpen(false);
              if (!filters.university) {
                setUniversityQuery("");
              }
            }, 150);
          }}
          placeholder={t("allUniversities")}
          className="w-full min-w-0 rounded-2xl border border-slate-200 py-3 !pe-12 !ps-11 outline-none ring-brand-300 focus:ring"
        />
        {universityQuery ? (
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              setUniversityQuery("");
              setIsUniversityMenuOpen(false);
              onUniversitySelect("");
            }}
            className="absolute inset-y-0 end-4 my-auto inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label={language === "ar" ? "مسح البحث" : "Clear search"}
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
        {isUniversityMenuOpen ? (
          <div className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl bg-white p-2 shadow-[0_18px_44px_rgba(10,25,49,0.22)]">
            <button
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                setUniversityQuery("");
                setIsUniversityMenuOpen(false);
                onUniversitySelect("");
              }}
              className="flex w-full items-center rounded-2xl px-4 py-3 text-start text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              {t("allUniversities")}
            </button>
            {visibleUniversities.length ? (
              visibleUniversities.map((university) => (
                <button
                  key={university._id}
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    setUniversityQuery(universityName(language, university, tr));
                    setIsUniversityMenuOpen(false);
                    onUniversitySelect(university._id);
                  }}
                  className="flex w-full min-w-0 items-center justify-between gap-3 rounded-2xl px-4 py-3 text-start text-sm text-slate-700 transition hover:bg-slate-100"
                >
                  <span className="min-w-0 truncate font-medium">{universityName(language, university, tr)}</span>
                  {university.country?.name ? (
                    <span className="shrink-0 text-xs text-slate-400">{tv(university.country.name)}</span>
                  ) : null}
                </button>
              ))
            ) : (
              <div className="px-4 py-3 text-sm text-slate-400">{language === "ar" ? "لا توجد جامعات مطابقة" : "No matching universities"}</div>
            )}
          </div>
        ) : null}
      </div>
      <label className="min-w-0 text-sm text-slate-600">
        <span className="mb-1 block">{language === 'ar' ? 'المجال الرئيسي' : 'Main field'}</span>
        <select aria-label={language === 'ar' ? 'المجال الرئيسي' : 'Main field'} value={filters.mainCategory || ''} onChange={event=>onFilterChange('mainCategory',event.target.value)} className="w-full rounded-2xl border border-slate-200 px-4 py-3">
          <option value="">{language === 'ar' ? 'كل المجالات الرئيسية' : 'All main fields'}</option>
          {taxonomy?.categories.map(row=><option key={row.key} value={row.key}>{language === 'ar' ? row.ar : row.en}</option>)}
        </select>
      </label>
      <label className="min-w-0 text-sm text-slate-600">
      <span className="mb-1 block">{language === 'ar' ? 'التخصص' : 'Specialty'}</span>
      <SearchableSelect value={filters.fieldOfStudy || ''} onChange={value=>onFilterChange('fieldOfStudy',value)} placeholder={language === 'ar' ? 'كل التخصصات' : 'All specialties'} options={studyFields.map(row=>({value:row.name,label:tv(row.name)}))}/>
      </label>
      <label className="min-w-0 text-sm text-slate-600">
        <span className="mb-1 block">{language === 'ar' ? 'البرامج' : 'Programs'}</span>
        <SearchableSelect value={filters.programTitle || ''} onChange={value=>onFilterChange('programTitle',value)} placeholder={language === 'ar' ? 'كل البرامج' : 'All programs'} options={(taxonomy?.programTitles || []).map(title=>({value:title,label:tv(title)}))}/>
      </label>
      <select value={filters.language || ""} onChange={(event) => onFilterChange("language", event.target.value)} aria-label={language === "ar" ? "لغة الدراسة" : "Study language"} className="rounded-2xl border border-slate-200 px-4 py-3">
        <option value="">{language === "ar" ? "كل اللغات" : "All languages"}</option>
        {PROGRAM_LANGUAGES.map(option => <option key={option.value} value={option.value}>{language === "ar" ? option.ar : option.en}</option>)}
      </select>
      <div className="sm:col-span-2"><PriceRangeFilter minimum={filters.tuitionMin || ""} maximum={filters.tuitionMax || ""} onChange={(minimum, maximum) => {
        onFilterChange("tuitionMin", minimum);
        onFilterChange("tuitionMax", maximum);
      }} /></div>
      <select
        value={filters.sortBy}
        aria-label={language === "ar" ? "ترتيب النتائج" : "Sort results"}
        onChange={(event) => onFilterChange("sortBy", event.target.value)}
        className="rounded-2xl border border-slate-200 px-4 py-3 sm:col-span-2 lg:col-span-4"
      >
        <option value="">{t("sortByFeatured")}</option>
        <option value="tuition">{t("tuition")}</option>
        <option value="popularity">{t("popularity")}</option>
      </select>
    </div>
  );
};
