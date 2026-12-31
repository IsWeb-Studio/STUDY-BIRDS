import { isAxiosError } from "axios";
import { api } from "../../lib/api";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { GoogleSignInButton } from "../../components/auth/GoogleSignInButton";
import { GlassCode, GlassField } from "../../components/auth/glass/GlassField";
import { useGlass } from "../../components/auth/glass/GlassAuthLayout";
import { useSpill } from "../../components/auth/glass/useSpill";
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
  // No account exists until the emailed code is confirmed, for both ways of signing up.
  const [pending, setPending] = useState<{ values: RegisterValues; id: string } | null>(null);
  const [code, setCode] = useState("");
  const [resend, setResend] = useState(0);
  const [pendingGoogle, setPendingGoogle] = useState<string | null>(null);
  const [googleCode, setGoogleCode] = useState("");
  const [googleResend, setGoogleResend] = useState(0);
  useEffect(() => {
    if (!resend) return;
    const timer = window.setTimeout(() => setResend((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resend]);
  useEffect(() => {
    if (!googleResend) return;
    const timer = window.setTimeout(() => setGoogleResend((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [googleResend]);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(schema) });
  const passwordValue = watch("password", ""), nameValue = watch("name", ""), emailValue = watch("email", "");
  const ar = language === "ar", glass = useGlass();
  const { stage, spill } = useSpill<HTMLFormElement>(), { stage: googleStage, spill: spillGoogle } = useSpill<HTMLFormElement>();
  const CODE_FIELD = 'input[autocomplete="one-time-code"]';

  // The stronger the password, the clearer the window.
  useEffect(() => {
    if (pending || pendingGoogle) { glass.progress(0.4 + (pending ? code : googleCode).length * 0.1); return; }
    glass.progress(Math.min((nameValue || "").length / 6, 1) * 0.2 + Math.min((emailValue || "").length / 14, 1) * 0.2 + (passwordValue ? { weak: 0.15, medium: 0.4, strong: 0.6 }[passwordStrength(passwordValue)] : 0));
  }, [glass, nameValue, emailValue, passwordValue, pending, code, pendingGoogle, googleCode]);

  useEffect(() => {
    if (user) {
      navigate(getHomeRouteForRole(user.role, user.permissions), {
        replace: true,
      });
    }
  }, [navigate, user]);

  const onSubmit = async (values: RegisterValues, resendOnly = false) => {
    setFormError("");
    try {
      const user = await registerUser({ ...values, referralCode, ...(pending ? { registrationId: pending.id, ...(!resendOnly ? { registrationCode: code } : {}) } : {}) });
      navigate(getHomeRouteForRole(user.role, user.permissions));
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 428 && error.response.data?.requiresRegistrationVerification) {
        setPending({ values, id: error.response.data.registrationId });
        setCode(""); setResend(60);
        return;
      }
      if (pending && !resendOnly && isAxiosError(error) && error.response) { spill(code.length, CODE_FIELD); setCode(""); }
      else glass.refog();
      setFormError(getErrorMessage(error, t("authFailed")));
    }
  };

  const handleGoogleCredential = async (credential: string, emailCode?: string) => {
    setFormError("");
    setGoogleSubmitting(true);

    try {
      const user = await googleLogin(credential, emailCode, referralCode);
      setPendingGoogle(null);
      navigate(getHomeRouteForRole(user.role, user.permissions));
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 428 && (error.response.data?.requiresEmailVerification || error.response.data?.requiresTwoFactor)) {
        setPendingGoogle(credential); setGoogleCode(""); setGoogleResend(60);
        return;
      }
      if (emailCode && isAxiosError(error) && error.response) { spillGoogle(emailCode.length, CODE_FIELD); setGoogleCode(""); }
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
      <h1>{pending || pendingGoogle ? (ar ? "أكّد بريدك" : "Confirm your email") : t("createAccount")}</h1>
      <form ref={stage} hidden={Boolean(pendingGoogle)} noValidate onSubmit={handleSubmit((values) => onSubmit(pending?.values || values))}>
        <fieldset hidden={Boolean(pending)} disabled={Boolean(pending)} className="grid gap-4">
          <GlassField label={t("name")} autoComplete="name" error={errors.name ? (ar ? "اكتب اسمك الكامل" : "Enter your full name") : undefined} {...register("name")} />
          <GlassField label={t("email")} type="email" autoComplete="email" placeholder=" " error={errors.email ? (ar ? "اكتب بريدًا إلكترونيًا صحيحًا" : "Enter a valid email address") : undefined} {...register("email")} />
          <div>
            <GlassField label={t("password")} type="password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
            <PasswordStrengthBar value={passwordValue} language={language} />
          </div>
          {formError && !pending ? <p role="alert" className="glass-error !mt-0">{formError}</p> : null}
        </fieldset>
        {pending ? (
          <>
            <p role="status" className="glass-hint !mt-0">
              {ar ? "أرسلنا رمزًا إلى " : "We sent a code to "}<bdi className="font-bold">{pending.values.email}</bdi>
              {ar ? ". لم يتم إنشاء حسابك بعد. أدخل الرمز لإتمام التسجيل." : ". No account has been created yet. Enter the code to finish signup."}
            </p>
            <GlassCode autoFocus label={ar ? "رمز التأكيد" : "Verification code"} value={code} error={formError || undefined} onChange={(value) => { setCode(value); if (value) setFormError(""); }} />
          </>
        ) : null}
        <button type="submit" data-glass-submit="" disabled={isSubmitting || Boolean(pending && !/^\d{6}$/.test(code))} className="glass-button">
          {isSubmitting ? t("creatingAccount") : pending ? (ar ? "تأكيد وإنشاء الحساب" : "Verify and create account") : t("register")}
        </button>
        {pending ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="glass-link disabled:no-underline" disabled={isSubmitting || resend > 0} onClick={() => void onSubmit(pending.values, true)}>{resend > 0 ? `${ar ? "إعادة الإرسال بعد" : "Resend in"} ${resend}s` : (ar ? "إعادة إرسال الرمز" : "Resend code")}</button>
            <button type="button" className="glass-link" disabled={isSubmitting} onClick={() => {
              void api.post("/auth/register-web/cancel", { registrationId: pending.id }).catch(() => {});
              setPending(null); setCode(""); setFormError("");
            }}>{ar ? "إلغاء التسجيل" : "Cancel signup"}</button>
          </div>
        ) : null}
      </form>

      {pendingGoogle ? (
        <form ref={googleStage} onSubmit={(event) => {
          event.preventDefault();
          if (!/^\d{6}$/.test(googleCode)) { setFormError(ar ? "أدخل رمزًا من 6 أرقام." : "Enter a six-digit code."); return; }
          void handleGoogleCredential(pendingGoogle, googleCode);
        }}>
          <p className="glass-hint !mt-0">{ar ? "أدخل الرمز المرسل إلى بريد Google لإتمام إنشاء حسابك." : "Enter the code sent to your Google email to finish creating your account."}</p>
          <GlassCode autoFocus label={ar ? "رمز التأكيد" : "Verification code"} value={googleCode} error={formError || undefined} onChange={(value) => { setGoogleCode(value); if (value) setFormError(""); }} />
          <button type="submit" data-glass-submit="" disabled={googleSubmitting} className="glass-button">{ar ? "تأكيد وإنهاء التسجيل" : "Verify and finish signup"}</button>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="glass-link disabled:no-underline" disabled={googleSubmitting || googleResend > 0} onClick={() => void handleGoogleCredential(pendingGoogle)}>{googleResend > 0 ? (ar ? `إعادة الإرسال بعد ${googleResend} ثانية` : `Resend in ${googleResend}s`) : (ar ? "إعادة إرسال الرمز" : "Resend code")}</button>
            <button type="button" className="glass-link" disabled={googleSubmitting} onClick={() => { setPendingGoogle(null); setGoogleCode(""); setFormError(""); }}>{ar ? "رجوع" : "Back"}</button>
          </div>
        </form>
      ) : null}

      {pending || pendingGoogle ? null : (
        <>
          {import.meta.env.VITE_GOOGLE_CLIENT_ID ? <div className="glass-or">{ar ? "أو" : "or"}</div> : null}
          <GoogleSignInButton language={language} mode="register" onCredential={handleGoogleCredential} />
        </>
      )}
      {googleSubmitting ? <p className="glass-hint text-center">{ar ? "جارٍ إنشاء الجلسة عبر Google…" : "Signing in with Google…"}</p> : null}

      <p className="mt-5 text-center text-base">{t("loginPrompt")}{" "}<Link to="/login" className="glass-link">{t("login")}</Link></p>
    </>
  );
};
