import { SkyHeader } from "../components/site/SkyHeader";
import { ArrowRight, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { getApiAssetUrl } from "../lib/api";
import { SITE_NAME, seoText } from "../seo/site";
import { contentService } from "../services/contentService";
import type { OurStory } from "../types";
import { getErrorMessage } from "../utils/errors";

const emptyStory: OurStory = {
  heroEyebrow: "",
  heroTitle: "",
  heroBody: "",
  heroImage: "",
  heroCtaText: "",
  heroCtaLink: "",
  storyEyebrow: "",
  storyTitle: "",
  storyBody: "",
  storyImage: "",
  missionTitle: "",
  missionBody: "",
  visionTitle: "",
  visionBody: "",
  foundersTitle: "",
  foundersBody: "",
  founders: [],
  timelineTitle: "",
  timelineBody: "",
  timelineItems: [],
  impactTitle: "",
  impactBody: "",
  impactStats: [],
  isPublished: true,
};

export const OurStoryPage = () => {
  const { language } = useLanguage();
  const [story, setStory] = useState<OurStory>(emptyStory);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadStory = async () => {
      setLoading(true);
      setError("");
      try {
        const storyData = await contentService.getOurStory();
        setStory(storyData);
      } catch (loadError) {
        setError(getErrorMessage(loadError, language === "ar" ? "تعذر تحميل صفحة قصتنا حاليًا." : "Unable to load the story page right now."));
      } finally {
        setLoading(false);
      }
    };

    loadStory();
  }, [language]);

  const timelineItems = useMemo(
    () => [...(story.timelineItems || [])].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [story.timelineItems]
  );

  const heroImage = getApiAssetUrl(story.heroImage);
  const storyImage = getApiAssetUrl(story.storyImage);

  return (
    <div className="space-y-16">
      <Seo
        title={seoText(language, `Our Story | ${SITE_NAME}`, `قصتنا | ${SITE_NAME}`)}
        description={seoText(
          language,
          `Read the story behind ${SITE_NAME}, meet the people behind the mission, and explore the milestones that shaped the journey.`,
          `اكتشف القصة وراء ${SITE_NAME}، وتعرّف على الأشخاص خلف الرسالة، واستعرض المحطات التي شكّلت الرحلة.`
        )}
      />

      <SkyHeader
        title={
              story.heroTitle || (language === "ar" ? "رحلة بُنيت حول الطالب، لا حول الإجراءات" : "A journey built around the student, not the paperwork")
        }
        body={
              story.heroBody ||
                (language === "ar"
                  ? "نؤمن أن الدراسة بالخارج رحلة تحتاج إلى وضوح ودعم حقيقي، لذلك بنينا Study Birds لتكون نقطة انطلاق موثوقة للطالب العربي."
                  : "We believe studying abroad needs clarity and real support, so we built Study Birds to be a trusted launch point for students.")
        }
        aside={heroImage ? <img src={heroImage} alt={story.heroTitle || "Our Story"} className="max-h-[26rem] w-full rounded-2xl object-cover" /> : undefined}
      >
            {story.heroCtaText ? (
              story.heroCtaLink ? (
                <a href={story.heroCtaLink} className="button-ticket">
                  {story.heroCtaText}
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                </a>
              ) : (
                <span className="button-ticket">
                  {story.heroCtaText}
                </span>
              )
            ) : null}
      </SkyHeader>

      {error ? <p role="alert" className="font-semibold text-rose-700">{error}</p> : null}

      <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <article>
          <h2 className="mt-4 text-3xl font-semibold text-slate-900">{story.storyTitle || (language === "ar" ? "قصة بدأت من احتياج حقيقي" : "A story born from a real need")}</h2>
          <p className="mt-5 text-lg leading-9 text-slate-700">
            {story.storyBody ||
              (language === "ar"
                ? "بدأت الفكرة من رغبة في جعل الطريق الدراسي أوضح وأسهل، بحيث يجد الطالب مكانًا يجمع له الإرشاد، الفرص، والمتابعة في تجربة واحدة متماسكة."
                : "The idea started from a desire to make the student journey clearer and easier with guidance, opportunities, and follow-up in one place.")}
          </p>
          {story.heroCtaText && story.heroCtaLink ? (
            <Link to="/our-event" className="mt-6 inline-flex items-center gap-2 font-semibold underline underline-offset-4">
              {language === "ar" ? "شاهد فعاليتنا أيضًا" : "See our event too"}
              <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
            </Link>
          ) : null}
        </article>

        <div className="space-y-6">
          {storyImage ? <img src={storyImage} alt="" className="max-h-80 w-full rounded-2xl object-cover" /> : null}
          <div className="grid gap-4 md:grid-cols-2">
            <article className="border-t-2 border-brand-900 pt-5">
              <h3 className="mt-4 text-2xl font-semibold text-slate-900">{story.missionTitle || (language === "ar" ? "رسالتنا" : "Our Mission")}</h3>
              <p className="mt-3 text-lg leading-9 text-slate-700">{story.missionBody || (language === "ar" ? "أن نمنح الطالب طريقًا أكثر وضوحًا نحو التعليم الدولي." : "To give students a clearer path toward global education.")}</p>
            </article>
            <article className="border-t-2 border-brand-900 pt-5">
              <h3 className="mt-4 text-2xl font-semibold text-slate-900">{story.visionTitle || (language === "ar" ? "رؤيتنا" : "Our Vision")}</h3>
              <p className="mt-3 text-lg leading-9 text-slate-700">{story.visionBody || (language === "ar" ? "أن تكون الفرص الأكاديمية العالمية أقرب، أوضح، وأكثر إنصافًا." : "To make global academic opportunities closer, clearer, and more accessible.")}</p>
            </article>
          </div>
        </div>
      </section>

      {(story.founders?.length || 0) > 0 ? (
        <section className="panel p-8">
          <div className="max-w-3xl">
            <h2 className="mt-3 text-3xl font-semibold text-slate-900">{story.foundersTitle || (language === "ar" ? "المؤسسون وقادة الفريق" : "Founders and leadership")}</h2>
            {story.foundersBody ? <p className="mt-3 text-lg leading-9 text-slate-700">{story.foundersBody}</p> : null}
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {story.founders?.map((founder, index) => (
              <article key={founder._id || index}>
                {founder.image ? (
                  <img src={getApiAssetUrl(founder.image)} alt={founder.name} className="h-72 w-full rounded-2xl object-cover" />
                ) : (
                  <div className="flex h-72 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                    <Users className="h-10 w-10" />
                  </div>
                )}
                <div className="pt-4">
                  <h3 className="text-2xl font-semibold text-slate-900">{founder.name}</h3>
                  {founder.role ? <p className="mt-2 text-sm font-semibold text-[#a84300]">{founder.role}</p> : null}
                  {founder.bio ? <p className="mt-4 text-lg leading-9 text-slate-700">{founder.bio}</p> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {(timelineItems.length || loading) ? (
        <section className="panel p-8">
          <div className="max-w-3xl">
            <h2 className="mt-3 text-3xl font-semibold text-slate-900">{story.timelineTitle || (language === "ar" ? "محطات شكلت قصتنا" : "Milestones that shaped our story")}</h2>
            <p className="mt-3 text-lg leading-9 text-slate-700">{story.timelineBody || (language === "ar" ? "محطات زمنية مختارة توضح كيف تطورت الفكرة والخدمة والأثر." : "A timeline of moments that shaped the service and its impact.")}</p>
          </div>
          <div className="mt-8 space-y-6">
            {timelineItems.map((item, index) => (
              <article key={item._id || index} className="grid gap-5 border-t border-slate-300 pt-6 lg:grid-cols-[160px_1fr_260px] lg:items-start">
                <div>
                  {item.year ? <div className="ticket-font text-3xl font-bold">{item.year}</div> : null}
                  {item.dateLabel ? <p className="mt-3 text-sm font-medium text-[#a84300]">{item.dateLabel}</p> : null}
                </div>
                <div>
                  <h3 className="text-2xl font-semibold text-slate-900">{item.title}</h3>
                  {item.body ? <p className="mt-4 text-lg leading-9 text-slate-700">{item.body}</p> : null}
                </div>
                {item.image ? <img src={getApiAssetUrl(item.image)} alt="" className="h-44 w-full rounded-2xl object-cover" /> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {(story.impactStats?.length || 0) > 0 ? (
        <section>
          <div className="max-w-3xl">
            <h2 className="mt-3 text-3xl font-semibold">{story.impactTitle || (language === "ar" ? "أثر يتوسع مع كل طالب" : "Impact that grows with every student")}</h2>
            <p className="mt-3 text-lg leading-9 text-slate-700">{story.impactBody}</p>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {story.impactStats?.map((stat, index) => (
              <article key={stat._id || index} className="border-t-2 border-brand-900 pt-5">
                <div className="ticket-font text-4xl font-bold">{stat.value}</div>
                <p className="mt-2 text-lg text-slate-700">{stat.label}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
