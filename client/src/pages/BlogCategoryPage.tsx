import { getApiAssetUrl } from "../lib/api";
import { SkyHeader } from "../components/site/SkyHeader";
import { TicketCard } from "../components/site/TicketCard";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { contentService } from "../services/contentService";
import type { ExhibitionArticle } from "../types";
import { getErrorMessage } from "../utils/errors";
import { getPaginatedItems } from "../utils/pagination";

const slugifyCategory = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

export const BlogCategoryPage = () => {
  const { language } = useLanguage();
  const { categorySlug = "" } = useParams();
  const [articles, setArticles] = useState<ExhibitionArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadArticles = async () => {
      setLoading(true);
      setError("");

      try {
        setArticles(getPaginatedItems(await contentService.getExhibitionArticles({ page: 1, limit: 24, paginate: true })));
      } catch (loadError) {
        setError(
          getErrorMessage(
            loadError,
            language === "ar" ? "تعذر تحميل تصنيف المدونة." : "Unable to load this blog category."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    loadArticles();
  }, [language]);

  const filteredArticles = useMemo(
    () => articles.filter((article) => slugifyCategory(article.category || "") === categorySlug),
    [articles, categorySlug]
  );
  const categoryName = filteredArticles[0]?.category || categorySlug.replace(/-/g, " ");

  return (
    <div className="space-y-6">
      <Seo
        title={language === "ar" ? `تصنيف ${categoryName}` : `${categoryName} Articles`}
        description={
          language === "ar"
            ? `تصفح مقالات تصنيف ${categoryName} داخل مدونة Study Birds.`
            : `Browse ${categoryName} articles in the Study Birds blog.`
        }
        canonicalPath={`/blog/category/${categorySlug}`}
      />

      <SkyHeader title={categoryName}>
        <Link to="/blog" className="button-quiet">{language === "ar" ? "العودة إلى المدونة" : "Back to blog"}</Link>
      </SkyHeader>

      {loading ? <div className="panel p-8 text-sm text-slate-500">{language === "ar" ? "جاري التحميل..." : "Loading..."}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

      {!loading && !error && filteredArticles.length === 0 ? (
        <div className="panel p-8 text-sm text-slate-600">
          {language === "ar" ? "لا توجد مقالات في هذا التصنيف حاليًا." : "There are no articles in this category yet."}
        </div>
      ) : null}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filteredArticles.map((article) => (
          <TicketCard key={article._id} to={`/blog/${article.slug}`} image={article.image ? getApiAssetUrl(article.image) : ""} title={article.title} action={language === "ar" ? "فتح المقال" : "Open article"}>
            <span className="line-clamp-3">{article.resolvedSeo?.metaDescription || article.summary}</span>
          </TicketCard>
        ))}
      </div>
    </div>
  );
};
