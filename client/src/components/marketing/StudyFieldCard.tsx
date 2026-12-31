import type { StudyField } from "../../types";
import { useLanguage } from "../../hooks/useLanguage";
import { getApiAssetUrl } from "../../lib/api";
import { TicketCard } from "../site/TicketCard";

export const StudyFieldCard = ({ studyField }: { studyField: StudyField }) => {
  const { t, tv } = useLanguage();
  return (
    <TicketCard
      to={`/programs?fieldOfStudy=${encodeURIComponent(studyField.name)}`}
      image={getApiAssetUrl(studyField.image)}
      title={tv(studyField.name)}
      action={t("ticketShowPrograms")}
    />
  );
};
