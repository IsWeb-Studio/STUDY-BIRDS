import { SkyHeader } from "../components/site/SkyHeader";
import { Link } from "react-router-dom";
import { Seo } from "../components/seo/Seo";
import { useLanguage } from "../hooks/useLanguage";
import { SITE_NAME, seoText } from "../seo/site";

export const NotFoundPage = () => {
  const { t, language } = useLanguage();

  return (
    <div>
      <Seo
        title={seoText(language, "Page Not Found", "Page Not Found")}
        description={seoText(
          language,
          `The requested page could not be found on ${SITE_NAME}.`,
          `The requested page could not be found on ${SITE_NAME}.`
        )}
        noIndex
      />
      <SkyHeader title={t("notFoundTitle")} body={t("notFoundBody")}>
        <div className="flex flex-wrap gap-3">
          <Link to="/" className="button-ticket">{t("returnHome")}</Link>
          <Link to="/programs" className="button-quiet">{t("programs")}</Link>
        </div>
      </SkyHeader>
    </div>
  );
};
