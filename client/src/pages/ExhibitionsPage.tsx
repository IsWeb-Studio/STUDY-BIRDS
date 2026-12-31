import { SkyHeader } from "../components/site/SkyHeader";
import { TicketCard } from "../components/site/TicketCard";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { SITE_NAME, seoText } from "../seo/site";
import { contentService } from "../services/contentService";
import type { Country, ExhibitionArticle } from "../types";
import { getErrorMessage } from "../utils/errors";
import { formatDate } from "../utils/format";
import { getPaginatedItems } from "../utils/pagination";

const slugifyCategory = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

export const ExhibitionsPage = () => {
  const { language, t, tv } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [articles, setArticles] = useState<ExhibitionArticle[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const selectedCountryId = searchParams.get("country") || "";
  const selectedCountry = useMemo(
    () => countries.find((country) => country._id === selectedCountryId),
    [countries, selectedCountryId]
  );

  useEffect(() => {
    const loadArticles = async () => {
      setLoading(true);
      setError("");

      try {
        const [articlesData, categoryData, countriesData] = await Promise.all([
          contentService.getExhibitionArticles({ page: 1, limit: 12, paginate: true, ...(selectedCountryId ? { country: selectedCountryId } : {}) }),
          contentService.getBlogCategories(),
          contentService.getCountries(),
        ]);
        setArticles(getPaginatedItems(articlesData));
        setCategories(categoryData);
        setCountries(getPaginatedItems(countriesData));
      } catch (loadError) {
        setError(
          getErrorMessage(
            loadError,
            language === "ar"
              ? "تعذر تحميل محتوى محطة المعارض حاليًا."
              : "Unable to load the blog right now."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    loadArticles();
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

  const categoryLinks = useMemo(
    () =>
      categories
        .map((category) => ({
          name: category,
          slug: slugifyCategory(category),
        }))
        .filter((item) => item.slug),
    [categories]
  );

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, "Study Abroad Blog", "محطة المعارض")}
        description={seoText(
          language,
          `Explore fresh study abroad articles, university updates, and student guidance from ${SITE_NAME}.`,
          `استكشف أحدث المقالات والتحديثات والإرشادات الخاصة بالدراسة بالخارج من ${SITE_NAME}.`
        )}
        canonicalPath="/blog"
        keywords={["study abroad blog", "university updates", "articles", "محطة المعارض", "الدراسة بالخارج"]}
      />

      <SkyHeader title={language === "ar" ? "مقالات وموضوعات الدراسة بالخارج" : "Study abroad articles and updates"}>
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
          {language === "ar" ? `عرض مقالات ${tv(selectedCountry.name)}` : `Showing articles for ${tv(selectedCountry.name)}`}
        </p>
      ) : null}

      {categoryLinks.length ? (
        <section className="pills">
          {categoryLinks.map((category) => (
            <Link
              key={category.slug}
              to={`/blog/category/${category.slug}`}
              className="pill inline-flex items-center"
            >
              {category.name}
            </Link>
          ))}
        </section>
      ) : null}

      {loading ? <div className="panel p-8 text-sm text-slate-500">{language === "ar" ? "جاري تحميل المقالات..." : "Loading articles..."}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

      {!loading && !error && articles.length === 0 ? (
        <div className="panel p-10 text-center">
          <h2 className="text-2xl font-semibold text-slate-900">
            {selectedCountryId
              ? language === "ar"
                ? "لا توجد مقالات منشورة لهذه الدولة حاليًا"
                : "No articles have been published for this country yet"
              : language === "ar"
                ? "لا توجد مقالات منشورة حاليًا"
                : "No articles have been published yet"}
          </h2>
          <p className="mt-3 text-slate-600">
            {language === "ar"
              ? "بمجرد إضافة مقالات جديدة من لوحة التحكم ستظهر هنا تلقائيًا."
              : "As soon as new articles are added from the dashboard, they will appear here automatically."}
          </p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        {articles.map((article) => {
          const articleCount = article.articleHeadings?.filter(Boolean).length || article.sections?.length || 0;
          const date = article.publishedAt || article.createdAt;

          return (
            <TicketCard
              key={article._id}
              to={`/blog/${article.slug}`}
              image={article.image ? getApiAssetUrl(article.image) : ""}
              imageAlt={article.resolvedSeo?.imageAltText || ""}
              note={article.category || (article.featured ? (language === "ar" ? "مميز" : "Featured") : undefined)}
              title={article.title}
              figureLabel={date ? (language === "ar" ? "نُشر في" : "Published") : undefined}
              figure={date ? formatDate(date) : undefined}
              action={language === "ar" ? "فتح المقال" : "Open article"}
            >
              <span className="line-clamp-3">{article.resolvedSeo?.metaDescription || article.summary}</span>
              {articleCount ? <span className="mt-1 block text-slate-600">{language === "ar" ? `عدد الأقسام: ${articleCount}` : `Sections: ${articleCount}`}</span> : null}
            </TicketCard>
          );
        })}
      </div>
    </div>
  );
};
