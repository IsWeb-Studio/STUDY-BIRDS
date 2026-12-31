import type { Country } from "../../types";
import { useLanguage } from "../../hooks/useLanguage";
import { getDestinationImage } from "../../utils/marketingVisuals";
import { formatCurrency } from "../../utils/format";
import { TicketCard } from "../site/TicketCard";

export const DestinationCard = ({ country }: { country: Country }) => {
  const { t, tv, language } = useLanguage(), ar = language === "ar";
  return (
    <TicketCard
      to={`/universities?country=${country._id}`}
      image={getDestinationImage(country.name, country.heroImage)}
      title={tv(country.name)}
      figureLabel={ar ? "متوسط الرسوم" : "Average tuition"}
      figure={formatCurrency(country.averageTuition)}
      action={t("universities")}
    >
      {ar ? `الجامعات: ${country.universityCount || 0}، التخصصات: ${country.specialtyCount || 0}` : `Universities: ${country.universityCount || 0}, specialties: ${country.specialtyCount || 0}`}
    </TicketCard>
  );
};
