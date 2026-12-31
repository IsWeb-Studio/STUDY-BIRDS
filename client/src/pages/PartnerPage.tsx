import { Link } from "react-router-dom";
import { SkyHeader } from "../components/site/SkyHeader";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { SITE_NAME, seoText } from "../seo/site";

export const PartnerPage = () => {
  const { t, language } = useLanguage();

  return (
    <div>
      <Seo
        title={seoText(language, `Partner With ${SITE_NAME}`, `Partner With ${SITE_NAME}`)}
        description={seoText(
          language,
          `Partner with ${SITE_NAME} to reach qualified international students through a clearer admissions and recruitment workflow.`,
          `Partner with ${SITE_NAME} to reach qualified international students through a clearer admissions and recruitment workflow.`
        )}
      />
      <SkyHeader title={t("partnerTitle")} body={t("partnerBody")}>
        <Link to="/contact" className="button-ticket">{t("contact")}</Link>
      </SkyHeader>
    </div>
  );
};
