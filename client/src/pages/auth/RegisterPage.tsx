import { api } from "../../lib/api";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {isAxiosError} from 'axios';
import { GoogleSignInButton } from "../../components/auth/GoogleSignInButton";
import { FormInput } from "../../components/forms/FormInput";
import { PasswordStrengthBar, validatePassword } from "../../components/forms/PasswordStrengthBar";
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
  const [pending, setPending] = useState<{ values: RegisterValues; id: string } | null>(null);
  const [code, setCode] = useState('');
  const [resend, setResend] = useState(0);
  useEffect(() => {
    if (!resend) return;
    const timer = window.setTimeout(() => setResend(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resend]);
  const [formError, setFormError] = useState("");
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState<string | null>(null);
  const [googleCode, setGoogleCode] = useState('');
  const [googleResend, setGoogleResend] = useState(0);
  useEffect(() => {
    if (!googleResend) return;
    const timer=window.setTimeout(()=>setGoogleResend(value=>Math.max(0,value-1)),1000);
    return ()=>window.clearTimeout(timer);
  },[googleResend]);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(schema) });
  const passwordValue = watch("password", "");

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
        setCode(''); setResend(60);
        return;
      }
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
        setPendingGoogle(credential); setGoogleCode(''); setGoogleResend(60);
        return;
      }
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
    <div className="mx-auto max-w-xl panel p-8">
      <Seo
        title={seoText(language, "Create Account", "إنشاء حساب")}
        description={seoText(
          language,
          `Create your student account on ${SITE_NAME} to begin applying to universities abroad.`,
          `أنشئ حسابك الطلابي على ${SITE_NAME} لبدء التقديم على الجامعات في الخارج.`
        )}
        noIndex
      />
      <h1 className="text-3xl font-semibold text-slate-900">{t("createAccount")}</h1>
      <form onSubmit={handleSubmit(values => onSubmit(pending?.values || values))} className="mt-8 space-y-5">
        {formError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {formError}
          </div>
        ) : null}
        <fieldset disabled={Boolean(pending)} className="space-y-5">
        <FormInput label={t("name")} {...register("name")} error={errors.name?.message} />
        <FormInput label={t("email")} type="email" {...register("email")} error={errors.email?.message} />
        <div>
          <FormInput label={t("password")} type="password" autoComplete="new-password" {...register("password")} error={errors.password?.message} />
          <PasswordStrengthBar value={passwordValue} language={language} />
        </div>
        </fieldset>
        {pending && <div className="space-y-3" role="status">
          <p>{language === 'ar' ? `أرسلنا رمزًا إلى ${pending.values.email}. لم يتم إنشاء حسابك بعد. أدخل الرمز لإتمام التسجيل.` : `We sent a code to ${pending.values.email}. No account has been created yet. Enter the code to finish signup.`}</p>
          <FormInput label={language === 'ar' ? 'رمز التأكيد' : 'Verification code'} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="[0-9]{6}" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
          <button type="button" disabled={isSubmitting || resend > 0} onClick={() => void onSubmit(pending.values, true)}>{resend > 0 ? `${language === 'ar' ? 'إعادة الإرسال بعد' : 'Resend in'} ${resend}s` : (language === 'ar' ? 'إعادة إرسال الرمز' : 'Resend code')}</button>
          <button type="button" disabled={isSubmitting} className="ms-4" onClick={() => {
            void api.post('/auth/register-web/cancel', { registrationId: pending.id }).catch(() => {});
            setPending(null); setCode(''); setFormError('');
          }}>{language === 'ar' ? 'إلغاء التسجيل' : 'Cancel signup'}</button>
        </div>}
        <button type="submit" disabled={isSubmitting || Boolean(pending && !/^\d{6}$/.test(code))} className="w-full rounded-full bg-brand-900 px-5 py-3 font-semibold text-white">
          {isSubmitting ? t("creatingAccount") : pending ? (language === "ar" ? "تأكيد وإنشاء الحساب" : "Verify and create account") : t("register")}
        </button>
      </form>

      <div className="my-6 flex items-center gap-4 text-xs uppercase tracking-[0.2em] text-slate-400">
        <div className="h-px flex-1 bg-slate-200" />
        <span>{language === "ar" ? "أو" : "Or"}</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <GoogleSignInButton language={language} mode="register" onCredential={handleGoogleCredential} />
      {pendingGoogle && <form className="mt-5 space-y-3" onSubmit={event => {
        event.preventDefault();
        if (!/^\d{6}$/.test(googleCode)) {setFormError(language === 'ar' ? 'أدخل رمزًا من 6 أرقام.' : 'Enter a six-digit code.'); return;}
        void handleGoogleCredential(pendingGoogle,googleCode);
      }}>
        <p>{language === 'ar' ? 'أدخل الرمز المرسل إلى بريد Google لإتمام إنشاء حسابك.' : 'Enter the code sent to your Google email to finish creating your account.'}</p>
        <FormInput label={language === 'ar' ? 'رمز التأكيد' : 'Verification code'} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={googleCode} onChange={event=>setGoogleCode(event.target.value.replace(/\D/g,''))}/>
        <button type="submit" disabled={googleSubmitting} className="w-full rounded-full bg-brand-900 px-5 py-3 font-semibold text-white">{language === 'ar' ? 'تأكيد وإنهاء التسجيل' : 'Verify and finish signup'}</button>
        <button type="button" disabled={googleSubmitting || googleResend > 0} onClick={()=>void handleGoogleCredential(pendingGoogle)}>{googleResend > 0 ? (language === 'ar' ? `إعادة الإرسال بعد ${googleResend} ثانية` : `Resend in ${googleResend}s`) : (language === 'ar' ? 'إعادة إرسال الرمز' : 'Resend code')}</button>
      </form>}
      {googleSubmitting ? (
        <p className="mt-3 text-center text-sm text-slate-500">
          {language === "ar" ? "جارٍ إنشاء الجلسة عبر Google..." : "Signing in with Google..."}
        </p>
      ) : null}

      <p className="mt-5 text-center text-sm text-slate-600">
        {t("loginPrompt")}{" "}
        <Link to="/login" className="font-semibold text-brand-700">
          {t("login")}
        </Link>
      </p>
    </div>
  );
};
