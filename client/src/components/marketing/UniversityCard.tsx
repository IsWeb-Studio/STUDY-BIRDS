import { getApiAssetUrl } from "../../lib/api";
import type { University } from "../../types";
import { formatCurrency } from "../../utils/format";
import { useLanguage } from "../../hooks/useLanguage";
import { useContentTranslation } from "../../hooks/useContentTranslation";
import { campusFallbackImage } from "../../utils/marketingVisuals";
import { universityName } from "../../utils/localizedContent";
import { TicketCard } from "../site/TicketCard";

export const UniversityCard = ({ university }: { university: University }) => {
  const { t, tv, language } = useLanguage(), ar = language === "ar";
  const tr = useContentTranslation(language);
  const cover = university.logo || university.campusImages?.[0];
  const facts = [
    university.language ? (ar ? `اللغة: ${university.language}` : `Language: ${university.language}`) : "",
    ar ? `الطلاب: ${university.studentCount || 0}` : `Students: ${university.studentCount || 0}`,
    ar ? `التخصصات: ${university.specialtyCount || 0}` : `Specialties: ${university.specialtyCount || 0}`,
    university.ranking ? `${t("ranking")}: ${university.ranking}` : "",
  ].filter(Boolean);

  return (
    <TicketCard
      to={`/universities/${university._id}`}
      image={cover ? getApiAssetUrl(cover) : campusFallbackImage}
      whole={Boolean(cover)}
      note={[tv(university.country?.name), tr(university.city)].filter(Boolean).join(ar ? "، " : ", ")}
      title={universityName(language, university, tr)}
      figureLabel={ar ? "الرسوم من" : "Tuition from"}
      figure={formatCurrency(university.tuitionRange?.min)}
      action={t("viewUniversity")}
    >
      {university.featured ? <strong className="block text-[#a84300]">{t("featured")}</strong> : null}
      {facts.join(ar ? "، " : ", ")}
      {university.tuitionRange?.max ? <span className="block">{ar ? "الرسوم حتى " : "Tuition up to "}{formatCurrency(university.tuitionRange.max)}</span> : null}
    </TicketCard>
  );
};
