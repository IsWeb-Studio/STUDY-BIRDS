import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { GoogleSignInButton } from "../../components/auth/GoogleSignInButton";
import { GlassField } from "../../components/auth/glass/GlassField";
import { useGlass } from "../../components/auth/glass/GlassAuthLayout";
import { PasswordStrengthBar, passwordStrength, validatePassword } from "../../components/forms/PasswordStrengthBar";
import { Seo } from "../../components/seo/Seo";
import { useAuth } from "../../hooks/useAuth";
import { useLanguage } from "../../hooks/useLanguage";
import { getErrorMessage } from "../../utils/errors";
import { getHomeRouteForRole } from "../../utils/roleHome";
import { SITE_NAME, seoText } from "../../seo/site";

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().refine(v => !validatePassword(v), { message: "كلمة المرور لا تستوفي متطلبات الأمان" }),
});

type RegisterValues = z.infer<typeof schema>;

export const RegisterPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const referralCode = searchParams.get("ref") || undefined;
  const { register: registerUser, googleLogin, user } = useAuth();
  const { t, language } = useLanguage();
  const [formError, setFormError] = useState("");
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(schema) });
  const passwordValue = watch("password", ""), nameValue = watch("name", ""), emailValue = watch("email", "");
  const ar = language === "ar", glass = useGlass();

  // The stronger the password, the clearer the window.
  useEffect(() => {
    glass.progress(Math.min((nameValue || "").length / 6, 1) * 0.2 + Math.min((emailValue || "").length / 14, 1) * 0.2 + (passwordValue ? { weak: 0.15, medium: 0.4, strong: 0.6 }[passwordStrength(passwordValue)] : 0));
  }, [glass, nameValue, emailValue, passwordValue]);

  useEffect(() => {
    if (user) {
      navigate(getHomeRouteForRole(user.role, user.permissions), {
        replace: true,
      });
    }
  }, [navigate, user]);

  const onSubmit = async (values: RegisterValues) => {
    setFormError("");
    try {
      const user = await registerUser({ ...values, referralCode });
      navigate(getHomeRouteForRole(user.role, user.permissions));
    } catch (error) {
      glass.refog();
      setFormError(getErrorMessage(error, t("authFailed")));
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setFormError("");
    setGoogleSubmitting(true);

    try {
      const user = await googleLogin(credential, undefined, referralCode);
      navigate(getHomeRouteForRole(user.role, user.permissions));
    } catch (error) {
      setFormError(
        getErrorMessage(
          error,
          language === "ar"
            ? "تعذر إنشاء الحساب عبر Google. حاول مرة أخرى."
            : "Unable to continue with Google. Please try again."
        )
      );
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <>
      <Seo
        title={seoText(language, "Create Account", "إنشاء حساب")}
        description={seoText(
          language,
          `Create your student account on ${SITE_NAME} to begin applying to universities abroad.`,
          `أنشئ حسابك الطلابي على ${SITE_NAME} لبدء التقديم على الجامعات في الخارج.`
        )}
        noIndex
      />
      <h1>{t("createAccount")}</h1>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <GlassField label={t("name")} autoComplete="name" error={errors.name ? (ar ? "اكتب اسمك الكامل" : "Enter your full name") : undefined} {...register("name")} />
        <GlassField label={t("email")} type="email" autoComplete="email" placeholder=" " error={errors.email ? (ar ? "اكتب بريدًا إلكترونيًا صحيحًا" : "Enter a valid email address") : undefined} {...register("email")} />
        <div>
          <GlassField label={t("password")} type="password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
          <PasswordStrengthBar value={passwordValue} language={language} />
        </div>
        {formError ? <p role="alert" className="glass-error !mt-0">{formError}</p> : null}
        <button type="submit" disabled={isSubmitting} className="glass-button">{isSubmitting ? t("creatingAccount") : t("register")}</button>
      </form>

      {import.meta.env.VITE_GOOGLE_CLIENT_ID ? <div className="glass-or">{ar ? "أو" : "or"}</div> : null}
      <GoogleSignInButton language={language} mode="register" onCredential={handleGoogleCredential} />
      {googleSubmitting ? <p className="glass-hint text-center">{ar ? "جارٍ إنشاء الجلسة عبر Google…" : "Signing in with Google…"}</p> : null}

      <p className="mt-5 text-center text-base">{t("loginPrompt")}{" "}<Link to="/login" className="glass-link">{t("login")}</Link></p>
    </>
  );
};
