import { SkyHeader } from "../components/site/SkyHeader";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { SITE_NAME, seoText } from "../seo/site";
import { contentService } from "../services/contentService";
import type { OurService } from "../types";
import { getErrorMessage } from "../utils/errors";
import { renderRichTextLines } from "../utils/richText";
import { repairMojibake } from "../utils/textCodec";

export const ServiceDetailsPage = () => {
  const { language } = useLanguage();
  const { slug = "" } = useParams();
  const [service, setService] = useState<OurService | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadService = async () => {
      setLoading(true);
      setError("");

      try {
        setService(await contentService.getOurServiceBySlug(slug));
      } catch (loadError) {
        setError(
          getErrorMessage(
            loadError,
            language === "ar" ? "تعذر تحميل تفاصيل الخدمة." : "Unable to load the service details."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    loadService();
  }, [slug, language]);

  const normalizedService = useMemo(
    () =>
      service
        ? {
            ...service,
            title: repairMojibake(service.title),
            detailTitle: repairMojibake(service.detailTitle),
            detailBody: repairMojibake(service.detailBody),
          }
        : null,
    [service]
  );

  if (loading) {
    return <div className="panel p-8 text-sm text-slate-500">{language === "ar" ? "جارٍ تحميل الخدمة..." : "Loading service..."}</div>;
  }

  if (error || !normalizedService) {
    return (
      <div className="space-y-4">
        <Link to="/services" className="font-semibold underline underline-offset-4">
          {language === "ar" ? "العودة إلى خدماتنا" : "Back to services"}
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || (language === "ar" ? "الخدمة غير موجودة." : "Service not found.")}
        </div>
      </div>
    );
  }

  const heroImage = getApiAssetUrl(normalizedService.detailImage || normalizedService.image || "");
  const pageTitle = normalizedService.detailTitle || normalizedService.title;

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, pageTitle, pageTitle)}
        description={seoText(
          language,
          normalizedService.detailBody || `Read more about this service from ${SITE_NAME}.`,
          normalizedService.detailBody || `تعرّف على تفاصيل هذه الخدمة من ${SITE_NAME}.`
        )}
        type="article"
        canonicalPath={`/services/${normalizedService.slug || normalizedService._id}`}
      />

      <SkyHeader title={pageTitle} />

      <div className="flex justify-between gap-4">
        <Link to="/services" className="font-semibold underline underline-offset-4">
          {language === "ar" ? "العودة إلى كل الخدمات" : "Back to all services"}
        </Link>
      </div>

      <article className={heroImage ? "grid items-start gap-10 lg:grid-cols-2" : ""}>
          {heroImage ? <img src={heroImage} alt={pageTitle} className="max-h-[34rem] w-full rounded-2xl bg-white object-contain p-4" /> : null}
          <div>
            <div className="max-w-3xl space-y-4 text-lg leading-9 text-slate-700">
              {normalizedService.detailBody
                ? renderRichTextLines(normalizedService.detailBody)
                : renderRichTextLines(
                    language === "ar"
                      ? "لم يتم إضافة نص تفصيلي لهذه الخدمة بعد."
                      : "A detailed description has not been added for this service yet."
                  )}
            </div>

          </div>
      </article>
    </div>
  );
};
