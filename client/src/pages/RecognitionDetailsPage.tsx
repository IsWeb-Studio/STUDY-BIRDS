import { SkyHeader } from "../components/site/SkyHeader";
import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { SITE_NAME, seoText } from "../seo/site";
import { contentService } from "../services/contentService";
import type { Recognition } from "../types";
import { getErrorMessage } from "../utils/errors";
import { renderRichTextLines } from "../utils/richText";

export const RecognitionDetailsPage = () => {
  const { language } = useLanguage();
  const { slug = "" } = useParams();
  const [recognition, setRecognition] = useState<Recognition | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadRecognition = async () => {
      setLoading(true);
      setError("");

      try {
        setRecognition(await contentService.getRecognitionBySlug(slug));
      } catch (loadError) {
        setError(
          getErrorMessage(
            loadError,
            language === "ar" ? "تعذر تحميل تفاصيل الشهادة." : "Unable to load the recognition details."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    loadRecognition();
  }, [slug, language]);

  if (loading) {
    return <div className="panel p-8 text-sm text-slate-500">{language === "ar" ? "جارٍ تحميل الشهادة..." : "Loading recognition..."}</div>;
  }

  if (error || !recognition) {
    return (
      <div className="space-y-4">
        <Link to="/about" className="font-semibold underline underline-offset-4">
          {language === "ar" ? "العودة إلى من نحن" : "Back to about"}
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || (language === "ar" ? "الشهادة غير موجودة." : "Recognition not found.")}
        </div>
      </div>
    );
  }

  const heroImage = getApiAssetUrl(recognition.detailImage || recognition.image || "");
  const pageTitle = recognition.detailTitle || recognition.title;

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, pageTitle, pageTitle)}
        description={seoText(
          language,
          recognition.detailBody || `Read more about this recognition from ${SITE_NAME}.`,
          recognition.detailBody || `تعرّف على تفاصيل هذه الشهادة من ${SITE_NAME}.`
        )}
        type="article"
        canonicalPath={`/recognitions/${recognition.slug || recognition._id}`}
      />

      <SkyHeader title={pageTitle} />

      <div className="flex justify-between gap-4">
        <Link to="/about" className="font-semibold underline underline-offset-4">
          {language === "ar" ? "العودة إلى من نحن" : "Back to about"}
        </Link>
      </div>

      <article className={heroImage ? "grid items-start gap-10 lg:grid-cols-2" : ""}>
          {heroImage ? <img src={heroImage} alt={pageTitle} className="max-h-[34rem] w-full rounded-2xl bg-white object-contain p-4" /> : null}
          <div>
            <div className="max-w-3xl space-y-4 text-lg leading-9 text-slate-700">
              {recognition.detailBody
                ? renderRichTextLines(recognition.detailBody)
                : renderRichTextLines(
                    language === "ar"
                      ? "لم يتم إضافة نص تفصيلي لهذه الشهادة بعد."
                      : "A detailed description has not been added for this recognition yet."
                  )}
            </div>

            {recognition.link ? (
              <a
                href={recognition.link}
                target="_blank"
                rel="noreferrer"
                className="button-ticket mt-8"
              >
                {language === "ar" ? "الذهاب إلى الرابط" : "Go to link"}
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}

          </div>
      </article>
    </div>
  );
};
