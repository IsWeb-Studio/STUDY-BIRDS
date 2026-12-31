import { SkyHeader } from "../components/site/SkyHeader";
import { useEffect, useState } from "react";
import { Mail, MessageCircleMore } from "lucide-react";
import { Link } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useAuth } from "../hooks/useAuth";
import { useLanguage } from "../hooks/useLanguage";
import { useSiteSettings } from "../hooks/useSiteSettings";
import { studentService } from "../services/studentService";
import { SITE_NAME, seoText } from "../seo/site";
import type { AgencyRequest } from "../types";
import { getErrorMessage } from "../utils/errors";

export const BecomeAgentPage = () => {
  const { language } = useLanguage();
  const { user } = useAuth();
  const siteSettings = useSiteSettings();
  const [agencyRequest, setAgencyRequest] = useState<AgencyRequest | null>(null);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestMessage, setRequestMessage] = useState("");

  const isArabic = language === "ar";

  const benefits = isArabic
    ? [
        "وسّع دورك من طالب إلى وكيل يساعد طلابًا آخرين في رحلتهم الدراسية.",
        "استفد من منصة منظمة لمتابعة البرامج والجامعات والتواصل بشكل أوضح.",
        "ابدأ طلب الانضمام كوكيل مباشرة عبر فريق Study Birds.",
      ]
    : [
        "Grow from student to agent and support other students in their study journey.",
        "Use an organized platform to follow programs, universities, and communication more clearly.",
        "Start your onboarding request directly with the Study Birds team.",
      ];

  useEffect(() => {
    if (user?.role !== "student") {
      return;
    }

    studentService
      .getAgencyRequest()
      .then(setAgencyRequest)
      .catch(() => undefined);
  }, [user?.role]);

  const statusLabel =
    agencyRequest?.status === "approved"
      ? isArabic
        ? "تم قبول طلبك"
        : "Your request was approved"
      : agencyRequest?.status === "rejected"
        ? isArabic
          ? "تم رفض الطلب"
          : "Your request was rejected"
        : agencyRequest?.status === "pending"
          ? isArabic
            ? "طلبك قيد المراجعة"
            : "Your request is pending"
          : "";

  const handleAgencyRequest = async () => {
    setRequestLoading(true);
    setRequestError("");
    setRequestMessage("");

    try {
      const createdRequest = await studentService.createAgencyRequest();
      setAgencyRequest(createdRequest);
      setRequestMessage(isArabic ? "تم إرسال طلب الوكالة بنجاح." : "Agency request submitted successfully.");
    } catch (error) {
      setRequestError(getErrorMessage(error, isArabic ? "تعذر إرسال طلب الوكالة." : "Unable to submit agency request."));
    } finally {
      setRequestLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <Seo
        title={seoText(language, `Become an Agent | ${SITE_NAME}`, `كن وكيلاً | ${SITE_NAME}`)}
        description={seoText(
          language,
          `Learn how students can become agents with ${SITE_NAME} and start the onboarding process.`,
          `تعرّف على طريقة التحول من طالب إلى وكيل مع ${SITE_NAME} وابدأ خطوات الانضمام.`
        )}
      />

      <SkyHeader
        title={isArabic ? "كن وكيلاً مع Study Birds" : `Become an Agent with ${SITE_NAME}`}
        body={isArabic
          ? "إذا كنت طالبًا وتريد تطوير دورك، يمكنك بدء طريقك كوكيل ومساعدة طلاب آخرين في الوصول إلى البرامج والجامعات المناسبة لهم."
          : "If you are a student and want to grow your role, you can start your path as an agent and support other students in finding the right programs and universities."}
      >
          {statusLabel ? (
            <div className="mb-4 text-lg font-semibold">
              {statusLabel}
            </div>
          ) : null}
          {requestMessage ? <div className="mb-4 font-semibold text-emerald-800">{requestMessage}</div> : null}
          {requestError ? <div className="mb-4 font-semibold text-rose-700">{requestError}</div> : null}

          <div className="flex flex-wrap gap-3">
            {!user ? (
              <Link to="/login" className="button-ticket">
                {isArabic ? "سجل الدخول لتقديم الطلب" : "Sign in to request"}
              </Link>
            ) : user.role === "student" ? (
              <button
                type="button"
                onClick={handleAgencyRequest}
                disabled={requestLoading || agencyRequest?.status === "pending" || agencyRequest?.status === "approved"}
                className="button-ticket"
              >
                {requestLoading
                  ? isArabic
                    ? "جارٍ الإرسال..."
                    : "Submitting..."
                  : agencyRequest?.status === "pending"
                    ? isArabic
                      ? "الطلب قيد المراجعة"
                      : "Request pending"
                    : agencyRequest?.status === "approved"
                      ? isArabic
                        ? "تم قبول الطلب"
                        : "Request approved"
                      : isArabic
                        ? "طلب وكالة"
                        : "Request agency"}
              </button>
            ) : (
              <Link to="/partner/dashboard" className="button-ticket">
                {isArabic ? "افتح لوحة الوكيل" : "Open partner profile"}
              </Link>
            )}
            {siteSettings.whatsappUrl ? (
              <a
                href={siteSettings.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="button-quiet"
              >
                <MessageCircleMore className="h-4 w-4" />
                {isArabic ? "تواصل عبر واتساب" : "Contact on WhatsApp"}
              </a>
            ) : null}
            {siteSettings.contactEmail ? (
              <a
                href={`mailto:${siteSettings.contactEmail}`}
                className="button-quiet"
              >
                <Mail className="h-4 w-4" />
                {isArabic ? "راسلنا بالبريد" : "Email us"}
              </a>
            ) : null}
          </div>
      </SkyHeader>

      <section className="grid gap-x-10 gap-y-8 md:grid-cols-3">
        {benefits.map((benefit) => (
          <article key={benefit} className="border-t-2 border-brand-900 pt-5">
            <p className="text-lg leading-9">{benefit}</p>
          </article>
        ))}
      </section>
    </div>
  );
};
