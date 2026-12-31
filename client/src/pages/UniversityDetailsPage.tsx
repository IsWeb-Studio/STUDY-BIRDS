import { SkyHeader } from "../components/site/SkyHeader";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArticleContentSection } from "../components/content/ArticleContentSection";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { Seo } from "../components/seo/Seo";
import { useAuth } from "../hooks/useAuth";
import { useLanguage } from "../hooks/useLanguage";
import { pickLocalized, universityName } from "../utils/localizedContent";
import { useContentTranslation } from "../hooks/useContentTranslation";
import { getApiAssetUrl } from "../lib/api";
import { seoText } from "../seo/site";
import { studentService } from "../services/studentService";
import { universityService } from "../services/universityService";
import type { University } from "../types";
import { dt } from "../utils/dashboardTranslations";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency } from "../utils/format";

export const UniversityDetailsPage = () => {
  const { t, tv, language } = useLanguage();
  const tr = useContentTranslation(language);
  const { user } = useAuth();
  const { id = "" } = useParams();
  const [university, setUniversity] = useState<University | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [favoriteMessage, setFavoriteMessage] = useState("");

  useEffect(() => {
    const loadUniversity = async () => {
      setLoading(true);
      setLoadError("");

      try {
        const data = await universityService.getById(id);
        setUniversity(data);
      } catch (error) {
        setLoadError(getErrorMessage(error, dt(language, "loadUniversityFailed")));
      } finally {
        setLoading(false);
      }
    };

    loadUniversity();
  }, [id, language]);

  if (loading) {
    return (
      <>
        <Seo
          title={seoText(language, "University Details", "تفاصيل الجامعة")}
          description={seoText(
            language,
            "Explore university details, campus highlights, rankings, and tuition options.",
            "استكشف تفاصيل الجامعة وصور الحرم الجامعي والتصنيف وخيارات الرسوم."
          )}
        />
        <LoadingSpinner />
      </>
    );
  }

  if (!university || loadError) {
    return (
      <>
        <Seo
          title={seoText(language, "University Not Found", "الجامعة غير موجودة")}
          description={seoText(
            language,
            "The requested university could not be loaded.",
            "تعذر تحميل الجامعة المطلوبة."
          )}
          noIndex
        />
        <SkyHeader title={loadError || dt(language, "loadUniversityFailed")}>
          <Link to="/universities" className="button-ticket">
            {t("universities")}
          </Link>
        </SkyHeader>
      </>
    );
  }

  const coverImage = university.campusImages?.[0] || university.logo;
  const uName = universityName(language, university, tr);
  const uOverview = pickLocalized(language, university.overview, university.overviewEn, tr);
  const seoDescription =
    uOverview ||
    seoText(
      language,
      `Explore ${uName}, its city, ranking, and tuition options for international students.`,
      `استكشف ${uName} وتعرّف على المدينة والتصنيف وخيارات الرسوم للطلاب الدوليين.`
    );
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollegeOrUniversity",
    name: university.name,
    description: seoDescription,
    address: {
      "@type": "PostalAddress",
      addressLocality: university.city || "",
      addressCountry: university.country?.name || "",
    },
  };

  const handleFavorite = async () => {
    if (user?.role !== "student" || !university) return;
    setFavoriteLoading(true);
    setFavoriteMessage("");
    try {
      const result = await studentService.toggleFavorite({ itemType: "university", universityId: university._id });
      setFavoriteMessage("removed" in result ? (language === "ar" ? "تم حذف الجامعة من المفضلة." : "University removed from favorites.") : language === "ar" ? "تمت إضافة الجامعة إلى المفضلة." : "University added to favorites.");
    } catch (error) {
      setFavoriteMessage(getErrorMessage(error, language === "ar" ? "تعذر تحديث المفضلة." : "Unable to update favorites."));
    } finally {
      setFavoriteLoading(false);
    }
  };

  return (
    <div className="space-y-14">
      <Seo
        title={uName}
        description={seoDescription}
        keywords={[
          university.name,
          university.city || "",
          university.country?.name || "",
          "international university",
        ]}
        structuredData={structuredData}
      />
      <SkyHeader
        title={uName}
        aside={coverImage ? <img src={getApiAssetUrl(coverImage)} alt={uName} className={`max-h-96 w-full rounded-2xl ${university.campusImages?.[0] ? "object-cover" : "bg-white object-contain p-6"}`} /> : undefined}
      >
        <div className="tile tile-program">
          <div className="tile-main">
            <span aria-hidden="true" className="pass-paper" />
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
              {[
                [t("country"), tv(university.country?.name)],
                [t("city"), tr(university.city) || dt(language, "notAvailable")],
                [t("ranking"), university.ranking ? `#${university.ranking}` : dt(language, "notAvailable")],
                [t("partnerStatus"), university.isPartnerInstitution ? t("yes") : t("no")],
              ].map(([label, value]) => <div key={label}><dt className="text-base text-slate-600">{label}</dt><dd className="text-lg font-bold">{value}</dd></div>)}
            </dl>
          </div>
          <div className="tile-stub">
            <span aria-hidden="true" className="pass-paper" />
            <div className="md:text-center">
              <p className="text-base text-slate-600">{t("tuition")}</p>
              <p className="ticket-font text-lg font-bold tabular-nums">{formatCurrency(university.tuitionRange?.min)} - {formatCurrency(university.tuitionRange?.max)}</p>
            </div>
            <Link to={`/programs?university=${university._id}`} className="button-ticket shrink-0">{dt(language, "browsePrograms")}</Link>
          </div>
        </div>
        {user?.role === "student" ? (
          <button type="button" onClick={handleFavorite} disabled={favoriteLoading} className="button-quiet mt-5">
            {favoriteLoading ? (language === "ar" ? "جارٍ الحفظ..." : "Saving...") : language === "ar" ? "أضف إلى المفضلة" : "Add to Favorites"}
          </button>
        ) : null}
        {favoriteMessage ? <p role="status" className="mt-3">{favoriteMessage}</p> : null}
      </SkyHeader>

      {uOverview ? (
        <section>
          <h2>{t("overview")}</h2>
          <p className="mt-3 max-w-3xl whitespace-pre-line text-lg leading-9 text-slate-700">{uOverview}</p>
        </section>
      ) : null}

      <ArticleContentSection article={university} language={language} />

      {university.campusImages?.length ? (
        <section>
          <h2>{dt(language, "availableCampusPhotos")}</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {university.campusImages.map((imageUrl) => (
              <img key={imageUrl} src={getApiAssetUrl(imageUrl)} alt={uName} className="h-56 w-full rounded-2xl object-cover" />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
