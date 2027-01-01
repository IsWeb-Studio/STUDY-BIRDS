import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { LanguageRouteSync } from "../components/seo/LanguageRouteSync";
import { FloatingAssistant } from "../components/FloatingAssistant";
import { LeadCapturePrompt } from "../components/LeadCapturePrompt";
import { AppRoutes } from "../routes/AppRoutes";
import { ConnectivityBanner } from "../components/ConnectivityBanner";

export default function App() {
  const { pathname, hash } = useLocation();
  const accountFlow = ["/login", "/register", "/forgot-password", "/account/security", "/mobile-sign-in", "/account/verify-registration"].includes(pathname);
  useLayoutEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const targetId = decodeURIComponent(hash.slice(1));
    document.getElementById(targetId)?.scrollIntoView();
  }, [pathname, hash]);

  return (
    <>
      <ConnectivityBanner />
      <LanguageRouteSync />
      <AppRoutes />
      {!accountFlow ? <><LeadCapturePrompt /><FloatingAssistant /></> : null}
    </>
  );
}
