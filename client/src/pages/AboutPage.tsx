import { SkyHeader } from "../components/site/SkyHeader";
import { TicketCard } from "../components/site/TicketCard";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { SITE_NAME, seoText } from "../seo/site";
import { contentService } from "../services/contentService";
import type { Recognition } from "../types";
import { getErrorMessage } from "../utils/errors";
import { getPaginatedItems } from "../utils/pagination";
import { repairMojibake } from "../utils/textCodec";

export const AboutPage = () => {
  const { t, language } = useLanguage();
  const [recognitions, setRecognitions] = useState<Recognition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadRecognitions = async () => {
      setLoading(true);
      setError("");

      try {
        const recognitionsData = await contentService.getRecognitions({ page: 1, limit: 12, paginate: true, featuredOnly: true });
        setRecognitions(getPaginatedItems(recognitionsData).filter((recognition) => recognition.featured !== false));
      } catch (loadError) {
        setError(getErrorMessage(loadError, language === "ar" ? "تعذر تحميل محتوى صفحة من نحن حاليًا." : "Unable to load the About page content right now."));
      } finally {
        setLoading(false);
      }
    };

    loadRecognitions();
  }, [language]);

  const quickLinks = [
    {
      href: "/about",
      title: language === "ar" ? "من نحن" : "About Us",
      body:
        language === "ar"
          ? "تعرّف على رؤية Study Birds وطريقتنا في مرافقة الطالب من أول استشارة حتى بداية الرحلة الجامعية."
          : "Get to know the Study Birds vision and the way we guide students from first consultation to university arrival.",
    },
    {
      href: "/our-event",
      title: language === "ar" ? "فعاليتنا" : "Our Event",
      body:
        language === "ar"
          ? "تابع الفعالية القادمة، واحجز مقعدك بسرعة، واستعرض أهم معارضنا وندواتنا السابقة."
          : "Follow the next event, reserve your seat quickly, and explore our fairs and webinars.",
    },
    {
      href: "/our-story",
      title: language === "ar" ? "قصتنا" : "Our Story",
      body:
        language === "ar"
          ? "اقرأ كيف بدأت الفكرة، وكيف تطورت خدماتنا وشراكاتنا لخدمة الطلاب العرب في الخارج."
          : "Read how the idea started and how our services and partnerships evolved to support Arab students abroad.",
    },
  ];

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, `About ${SITE_NAME}`, `عن ${SITE_NAME}`)}
        description={seoText(
          language,
          `Learn how ${SITE_NAME} helps students compare universities, apply to international programs, and stay connected through events and student communities.`,
          `تعرّف على كيفية مساعدة ${SITE_NAME} للطلاب في مقارنة الجامعات، واختيار البرامج، والبقاء على تواصل من خلال الفعاليات والمجتمع الطلابي.`
        )}
      />

      <SkyHeader title={t("aboutTitle")} body={t("aboutBody")} />

      {error ? <p role="alert" className="font-semibold text-rose-700">{error}</p> : null}

      <section className="grid gap-x-10 gap-y-8 md:grid-cols-2">
        {quickLinks.map((item) => (
          <Link key={item.href} to={item.href} className="group border-t-2 border-brand-900 pt-5">
            <h2 className="underline-offset-8 group-hover:underline">{item.title}</h2>
            <p className="mt-2 text-lg leading-9 text-slate-700">{item.body}</p>
          </Link>
        ))}
      </section>

      <section className="pt-8">
        <h2>{t("recognitionsTitle")}</h2>
        <p className="mt-2 max-w-2xl text-lg leading-8 text-slate-700">{t("recognitionsBody")}</p>
        {loading ? <p className="mt-6">{language === "ar" ? "جارٍ تحميل الشهادات..." : "Loading recognitions..."}</p> : null}
        {!loading && recognitions.length ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recognitions.map((recognition) => (
              <TicketCard
                key={recognition._id}
                to={`/recognitions/${recognition.slug || recognition._id}`}
                image={recognition.image ? getApiAssetUrl(recognition.image) : ""}
                whole
                title={repairMojibake(recognition.title)}
                action={t("viewRecognition")}
              />
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
};
