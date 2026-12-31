import { getHomeRouteForRole } from "../utils/roleHome";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HeroSection } from "../components/marketing/HeroSection";
import { Seo } from "../components/seo/Seo";
import { Questions } from "../components/site/Questions";
import { Rail } from "../components/site/Rail";
import { SkyBand } from "../components/site/SkyHeader";
import { TicketCard } from "../components/site/TicketCard";
import { DestinationCard } from "../components/marketing/DestinationCard";
import { StudyFieldCard } from "../components/marketing/StudyFieldCard";
import { UniversityCard } from "../components/marketing/UniversityCard";
import { TestimonialCard } from "../components/marketing/TestimonialCard";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { useAuth } from "../hooks/useAuth";
import { contentService } from "../services/contentService";
import type { Country, Faq, OurService, Recognition, StudyField, Testimonial, University } from "../types";
import { useLanguage } from "../hooks/useLanguage";
import { SITE_NAME, getSiteUrl, seoText } from "../seo/site";
import { dt } from "../utils/dashboardTranslations";
import { journeyShowcaseImages } from "../utils/marketingVisuals";
import { repairMojibake } from "../utils/textCodec";

const isMeaningfulServiceTitle = (value: string) => {
  const text = repairMojibake(value).trim();

  if (text.length < 4) {
    return false;
  }

  if (/\s/.test(text)) {
    return true;
  }

  const normalizedChars = Array.from(text.replace(/[^\p{L}\p{N}]/gu, ""));
  return new Set(normalizedChars).size >= 5;
};

export const HomePage = () => {
  const { t, tv, language } = useLanguage();
  const { user } = useAuth();
  const [countries, setCountries] = useState<Country[]>([]);
  const [studyFields, setStudyFields] = useState<StudyField[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [recognitions, setRecognitions] = useState<Recognition[]>([]);
  const [services, setServices] = useState<OurService[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [contentLoading, setContentLoading] = useState(true);
  const [contentLoadFailed, setContentLoadFailed] = useState(false);
  const [selectedUniversityCountry, setSelectedUniversityCountry] = useState("all");
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const primaryHref = user ? getHomeRouteForRole(user.role, user.permissions) : "/register";

  const primaryLabel =
    !user ? t("startJourney") : user.role === "student" ? t("studentProfile") : user.role === "partner" ? dt(language, "profileHub") : t("dashboard");

  useEffect(() => {
    let active = true;

    contentService
      .getHomePageContent()
      .then((data) => {
        if (!active) {
          return;
        }

        setCountries(data.countries);
        setStudyFields(data.studyFields);
        setUniversities(data.universities);
        setTestimonials(data.testimonials);
        setRecognitions(data.recognitions);
        setServices(data.services);
        setFaqs(data.faqs);
        setContentLoadFailed(false);
      })
      .catch(() => {
        if (active) {
          setContentLoadFailed(true);
        }
      })
      .finally(() => {
        if (active) {
          setContentLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const universityCountries = universities.reduce<Country[]>((list, university) => {
    if (!university.country?._id || list.some((country) => country._id === university.country?._id)) {
      return list;
    }

    return [...list, university.country];
  }, []);

  const visibleUniversities = universities
    .filter((university) => selectedUniversityCountry === "all" || university.country?._id === selectedUniversityCountry);

  const homeDescription = seoText(
    language,
    `Explore universities, compare international programs, and apply to study abroad with ${SITE_NAME} in English and Arabic.`,
    `استكشف الجامعات، وقارن البرامج الدولية، وقدّم للدراسة بالخارج مع ${SITE_NAME} باللغتين العربية والإنجليزية.`
  );

  const normalizedHomeDescription = repairMojibake(homeDescription);

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: getSiteUrl(),
      email: import.meta.env.VITE_CONTACT_EMAIL?.trim() || "hello@studybirds.net",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: getSiteUrl(),
      inLanguage: ["en", "ar"],
      potentialAction: {
        "@type": "SearchAction",
        target: `${getSiteUrl()}/programs?keyword={search_term_string}&lang=${language}`,
        "query-input": "required name=search_term_string",
      },
    },
  ];

  const displayedFaqs = faqs.slice(0, 4);
  const normalizedServices = services.map((service) => ({
    ...service,
    title: repairMojibake(service.title),
    detailTitle: repairMojibake(service.detailTitle),
    detailBody: repairMojibake(service.detailBody),
  }));
  const fallbackServices: OurService[] = [
    {
      _id: "fallback-service-1",
      title: language === "ar" ? "\u0627\u0644\u0642\u0628\u0648\u0644 \u0627\u0644\u062C\u0627\u0645\u0639\u064A" : "University admissions",
      image: "",
      detailTitle: "",
      detailBody: "",
      detailImage: "",
      featured: true,
      sortOrder: 0,
    },
    {
      _id: "fallback-service-2",
      title: language === "ar" ? "\u062A\u062C\u0647\u064A\u0632 \u0627\u0644\u0645\u0633\u062A\u0646\u062F\u0627\u062A" : "Document preparation",
      image: "",
      detailTitle: "",
      detailBody: "",
      detailImage: "",
      featured: true,
      sortOrder: 1,
    },
    {
      _id: "fallback-service-3",
      title: language === "ar" ? "\u062F\u0639\u0645 \u0627\u0644\u062A\u0623\u0634\u064A\u0631\u0629 \u0648\u0627\u0644\u0625\u0642\u0627\u0645\u0629" : "Visa and residency support",
      image: "",
      detailTitle: "",
      detailBody: "",
      detailImage: "",
      featured: true,
      sortOrder: 2,
    },
  ];
  const visibleServices = normalizedServices.filter((service) => isMeaningfulServiceTitle(service.title));
  const homepageServices = visibleServices.length ? visibleServices : fallbackServices;

  return (
    <>
      <Seo
        title={seoText(language, "Study Abroad Platform", "منصة الدراسة بالخارج")}
        description={normalizedHomeDescription}
        keywords={[
          SITE_NAME,
          "study abroad platform",
          "international programs",
          "university applications",
          "الدراسة بالخارج",
          "التقديم على الجامعات",
        ]}
        structuredData={structuredData}
      />

      <HeroSection />

      <div className="container-shell space-y-20 pb-0 pt-16">
        {contentLoading ? <div aria-busy="true"><LoadingSpinner /></div> : null}
        {contentLoadFailed ? (
          <p role="alert" className="text-lg font-semibold">
            {language === "ar" ? "تعذر تحميل بعض أقسام الصفحة. حدّث الصفحة، أو تصفح " : "Some sections could not be loaded. Refresh the page, or browse "}
            <Link to="/programs" className="underline underline-offset-4">{t("programs")}</Link>
          </p>
        ) : null}

        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
          {[
            { label: t("studentsHelped"), value: "50,000+" },
            { label: t("programs"), value: "10,000+" },
            { label: t("partnerInstitutions"), value: "500+" },
            { label: t("studyDestinations"), value: "20+" },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse">
              <dt className="text-lg text-slate-700">{stat.label}</dt>
              <dd dir="ltr" className="ticket-font text-start text-[clamp(1.9rem,4.4vw,3.2rem)] font-bold leading-tight rtl:text-right">{stat.value}</dd>
            </div>
          ))}
        </dl>

        {countries.length ? (
          <Rail title={t("featuredDestinations")}>
            {countries.map((country) => <DestinationCard key={country._id} country={country} />)}
          </Rail>
        ) : null}

        {universities.length ? (
          <Rail
            title={t("featuredUniversities")}
            filters={
              <>
                <button type="button" aria-pressed={selectedUniversityCountry === "all"} onClick={() => setSelectedUniversityCountry("all")} className={`pill ${selectedUniversityCountry === "all" ? "pill-on" : ""}`}>{t("allCountries")}</button>
                {universityCountries.map((country) => (
                  <button key={country._id} type="button" aria-pressed={selectedUniversityCountry === country._id} onClick={() => setSelectedUniversityCountry(country._id)} className={`pill ${selectedUniversityCountry === country._id ? "pill-on" : ""}`}>{tv(country.name)}</button>
                ))}
              </>
            }
          >
            {visibleUniversities.map((university) => <UniversityCard key={university._id} university={university} />)}
          </Rail>
        ) : null}

        {studyFields.length ? (
          <Rail title={t("studyFieldsTitle")} body={t("studyFieldsBody")}>
            {studyFields.map((studyField) => <StudyFieldCard key={studyField._id} studyField={studyField} />)}
          </Rail>
        ) : null}

        <Rail title={t("servicesTitle")} body={t("servicesBody")}>
          {homepageServices.map((service) => (
            <TicketCard
              key={service._id}
              to={service._id.startsWith("fallback-service-") ? "/services" : `/services/${service.slug || service._id}`}
              image={service.image}
              whole
              title={service.title}
              action={language === "ar" ? "التفاصيل" : "Details"}
            />
          ))}
        </Rail>

        <Rail title={recognitions.length ? t("recognitionsTitle") : t("homeExperienceTitle")} narrow>
          {recognitions.length
            ? recognitions.map((recognition) => (
                <TicketCard key={recognition._id} to={`/recognitions/${recognition.slug || recognition._id}`} image={recognition.image || ""} whole title={recognition.title} action={t("viewRecognition")} />
              ))
            : journeyShowcaseImages.map((image) => (
                <img key={image.title} src={image.src} alt={image.title} loading="lazy" className="h-48 rounded-2xl object-cover" />
              ))}
        </Rail>

        {testimonials.length ? (
          <Rail title={t("testimonialsTitle")}>
            {testimonials.map((testimonial) => <TestimonialCard key={testimonial._id} testimonial={testimonial} />)}
          </Rail>
        ) : null}

        {faqs.length ? (
          <section id="faq" className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2>{t("faqTitle")}</h2>
              <p className="mt-2 text-lg leading-8 text-slate-700">{t("faqBody")}</p>
              {faqs.length > 4 ? <Link to="/faqs" className="button-quiet mt-6">{language === "ar" ? "كل الأسئلة" : "All questions"}</Link> : null}
            </div>
            <Questions faqs={displayedFaqs} openId={openFaqId} onToggle={(id) => setOpenFaqId((current) => (current === id ? null : id))} />
          </section>
        ) : null}

        <SkyBand title={t("readyNextChapter")} body={t("ctaDescription")}>
          <Link to={primaryHref} className="button-ticket !min-h-14 !px-9 !text-lg">{primaryLabel}</Link>
        </SkyBand>
      </div>
    </>
  );
};
