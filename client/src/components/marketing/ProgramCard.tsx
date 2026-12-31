import { School } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { Program } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { formatCurrency } from "../../utils/format";
import { useLanguage } from "../../hooks/useLanguage";
import { useContentTranslation } from "../../hooks/useContentTranslation";
import { findProgramLanguage, PROGRAM_DEGREE_LEVELS } from "../../constants/programOptions";
import { getApiAssetUrl } from "../../lib/api";
import { programTitle, universityName } from "../../utils/localizedContent";

export const ProgramCard = ({ program }: { program: Program }) => {
  const { t, tv, language } = useLanguage();
  const tr = useContentTranslation(language);
  const { user } = useAuth();
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const universityLogo = getApiAssetUrl(program.university?.logo);
  const isPartnerUser = user?.role === "partner";
  const visibleTuition = isPartnerUser ? program.partnerTuition ?? program.tuition : program.tuition;
  const hasPartnerDiscount = isPartnerUser && typeof program.partnerTuition === "number" && typeof program.tuition === "number" && program.partnerTuition < program.tuition;
  const degree = PROGRAM_DEGREE_LEVELS.find((option) => option.value === program.degreeLevel);
  const programLanguage = findProgramLanguage(program.language || "");

  const facts = [
    degree ? t(degree.translationKey) : tv(program.degreeLevel),
    program.language ? (programLanguage ? (language === "ar" ? programLanguage.ar : programLanguage.en) : program.language) : "",
    program.fieldOfStudy ? tv(program.fieldOfStudy) : "",
  ].filter(Boolean);

  return (
    <article className="tile tile-program">
      <div className="tile-main">
        <span aria-hidden="true" className="pass-paper" />
        <div className="flex items-start gap-4">
          {universityLogo && failedLogo !== universityLogo ? (
            <img src={universityLogo} alt="" loading="lazy" width={64} height={64} onError={() => setFailedLogo(universityLogo)} className="h-16 w-16 shrink-0 rounded-xl object-contain" />
          ) : <span className="hidden h-16 w-16 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 sm:grid"><School className="h-7 w-7" /></span>}
          <div className="min-w-0">
            <h3 className="break-words text-xl font-bold leading-8">
              <Link to={`/programs/${program._id}`} className="underline-offset-4 hover:underline">{programTitle(language, program, tr)}</Link>
              {program.featured ? <span className="ms-3 inline-block rounded-full bg-accent-100 px-3 text-sm font-bold text-brand-900">{language === "ar" ? "مميز" : "Featured"}</span> : null}
            </h3>
            <p className="mt-1 text-base leading-7">{[universityName(language, program.university, tr), tv(program.university?.country?.name)].filter(Boolean).join(language === "ar" ? "، " : ", ")}</p>
            <p className="mt-1 text-base leading-7 text-slate-600">{facts.join(language === "ar" ? "، " : ", ")}</p>
          </div>
        </div>
      </div>
      <div className="tile-stub">
        <span aria-hidden="true" className="pass-paper" />
        <div className="md:text-center">
          <p className="text-sm text-slate-600">{isPartnerUser ? t("partnerPrice") : t("tuition")}</p>
          {hasPartnerDiscount && <p className="text-sm text-slate-600 line-through">{formatCurrency(program.tuition)}</p>}
          <p className="ticket-font whitespace-nowrap text-2xl font-bold tabular-nums">{formatCurrency(visibleTuition)}</p>
        </div>
        <Link to={`/programs/${program._id}#program-application`} className="button-ticket shrink-0">{language === "ar" ? "التقديم الآن" : "Apply now"}</Link>
      </div>
    </article>
  );
};
