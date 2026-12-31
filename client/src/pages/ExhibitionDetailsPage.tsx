import { SkyHeader } from "../components/site/SkyHeader";
import { PlayCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArticleContentSection } from "../components/content/ArticleContentSection";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { contentService } from "../services/contentService";
import type { ExhibitionArticle } from "../types";
import { getErrorMessage } from "../utils/errors";
import { formatDate } from "../utils/format";
import { renderRichTextLines } from "../utils/richText";
import { getYoutubeEmbedUrl } from "../utils/youtube";

export const ExhibitionDetailsPage = () => {
  const { language } = useLanguage();
  const { slug = "" } = useParams();
  const [article, setArticle] = useState<ExhibitionArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const articleContent = useMemo(() => {
    if (!article) {
      return null;
    }

    return {
      ...article,
      articleTitle: article.articleTitle || "",
      articleTitleColor: article.articleTitleColor || "#0f172a",
      articleHeadingColor: article.articleHeadingColor || "#0f172a",
      articleBodyColor: article.articleBodyColor || "#475569",
      articleHeadings:
        article.articleHeadings?.length
          ? article.articleHeadings
          : (article.sections || []).map((section) => section.title || "").filter((item) => item.trim()),
      articleBodies:
        article.articleBodies?.length
          ? article.articleBodies
          : (article.sections || []).map((section) => section.body || ""),
    };
  }, [article]);

  useEffect(() => {
    const loadArticle = async () => {
      setLoading(true);
      setError("");

      try {
        setArticle(await contentService.getExhibitionArticleBySlug(slug));
      } catch (loadError) {
        setError(
          getErrorMessage(
            loadError,
            language === "ar" ? "تعذر تحميل تفاصيل المقال." : "Unable to load the article."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    loadArticle();
  }, [slug, language]);

  const seo = article?.resolvedSeo;
  const mainEmbedUrl = article?.youtubeUrl ? getYoutubeEmbedUrl(article.youtubeUrl) : null;
  const heroImage = article?.image ? getApiAssetUrl(article.image) : "";

  if (loading) {
    return <div className="panel p-8 text-sm text-slate-500">{language === "ar" ? "جاري تحميل المقال..." : "Loading article..."}</div>;
  }

  if (error || !article || !articleContent || !seo) {
    return (
      <div className="space-y-4">
        <Link to="/blog" className="font-semibold underline underline-offset-4">
          {language === "ar" ? "العودة إلى المدونة" : "Back to the blog"}
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || (language === "ar" ? "المقال غير موجود." : "Article not found.")}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Seo
        title={seo.seoTitle}
        description={seo.metaDescription}
        keywords={seo.seoKeywords}
        noIndex={seo.robotsIndex === "noindex"}
        noFollow={seo.robotsFollow === "nofollow"}
        type="article"
        canonicalPath={`/blog/${article.slug}`}
        image={getApiAssetUrl(seo.ogImage)}
        twitterImage={getApiAssetUrl(seo.twitterImage)}
        articlePublishedTime={seo.publishedAt || article.createdAt || null}
        articleModifiedTime={seo.updatedAt || article.updatedAt || null}
        structuredData={article.articleSchema}
      />

      <SkyHeader
        title={article.title}
        body={seo.metaDescription}
        aside={heroImage ? <img src={heroImage} alt="" className="max-h-96 w-full rounded-2xl object-cover" /> : undefined}
      >
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-base font-semibold">
          {seo.publishedAt || article.createdAt ? <span>{formatDate(seo.publishedAt || article.createdAt || "")}</span> : null}
          {seo.authorName ? <span>{seo.authorName}</span> : null}
          <span>{language === "ar"
            ? `عدد الأقسام: ${articleContent.articleHeadings?.filter(Boolean).length || 0}`
            : `Sections: ${articleContent.articleHeadings?.filter(Boolean).length || 0}`}</span>
        </p>
      </SkyHeader>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/blog" className="font-semibold underline underline-offset-4">
          {language === "ar" ? "العودة إلى كل المقالات" : "Back to all articles"}
        </Link>
        {seo.categorySlug ? (
          <Link
            to={`/blog/category/${seo.categorySlug}`}
            className="pill inline-flex items-center"
          >
            {language === "ar" ? `تصنيف: ${seo.category}` : `Category: ${seo.category}`}
          </Link>
        ) : null}
      </div>

      <article>
        <div>
          <div className="max-w-3xl space-y-4 text-lg leading-9 text-slate-700">{renderRichTextLines(article.body)}</div>

          {mainEmbedUrl ? (
            <div className="mt-8 max-w-4xl overflow-hidden rounded-2xl bg-brand-900">
              <div className="flex items-center gap-2 border-b border-white/10 px-5 py-4 text-sm font-semibold text-white">
                <PlayCircle className="h-5 w-5 text-accent" />
                {language === "ar" ? "فيديو المقال" : "Article video"}
              </div>
              <iframe
                src={mainEmbedUrl}
                title={article.title}
                className="aspect-video w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : null}

          <div className="mt-10 border-t border-slate-200 pt-8">
            <ArticleContentSection article={articleContent} language={language} />
          </div>
        </div>
      </article>
    </div>
  );
};
