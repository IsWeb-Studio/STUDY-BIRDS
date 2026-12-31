import { IdentityLogin } from "../../components/auth/IdentityLogin";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { GlassCode, GlassField } from "../../components/auth/glass/GlassField";
import { useGlass } from "../../components/auth/glass/GlassAuthLayout";
import { useSpill } from "../../components/auth/glass/useSpill";
import { GoogleSignInButton } from "../../components/auth/GoogleSignInButton";
import { PasswordStrengthBar, validatePassword } from "../../components/forms/PasswordStrengthBar";
import { Seo } from "../../components/seo/Seo";
import { useAuth } from "../../hooks/useAuth";
import { useLanguage } from "../../hooks/useLanguage";
import { getErrorMessage } from "../../utils/errors";
import { getHomeRouteForRole } from "../../utils/roleHome";
import { SITE_NAME, seoText } from "../../seo/site";
import { authService } from "../../services/authService";
import type { User } from "../../types";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  twoFactorCode: z.string().optional(),
});

type LoginValues = z.infer<typeof schema>;

/** Long enough to see the window clear, short enough not to keep anyone waiting. */
const SUCCESS_REDIRECT_MS = 1250;

export const LoginPage = () => {
  const navigate = useNavigate();
  const { login, googleLogin, emailOtpLogin, user } = useAuth();
  const { t, language } = useLanguage();
  const reduceMotion = Boolean(useReducedMotion());
  const ar = language === "ar";

  const [requiresCode, setRequiresCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [passwordRejected, setPasswordRejected] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  // Set-password modal after Google login
  const [pendingRedirectUser, setPendingRedirectUser] = useState<import("../../types").User | null>(null);
  const [newPass, setNewPass] = useState("");
  const [newPassConfirm, setNewPassConfirm] = useState("");
  /** The first request for a code is a notice, not a mistake. */
  const [codeRefused, setCodeRefused] = useState(false);
  const [passError, setPassError] = useState("");
  const [passSaving, setPassSaving] = useState(false);

  // Google email verification state (428 flow)
  const [pendingGoogleCredential, setPendingGoogleCredential] = useState<string | null>(null);
  const [googleEmailCode, setGoogleEmailCode] = useState("");
  const [googleCodeError, setGoogleCodeError] = useState("");
  const [googleCodeCountdown, setGoogleCodeCountdown] = useState(0);
  const googleCountdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startGoogleCountdown = () => {
    setGoogleCodeCountdown(60);
    if (googleCountdownRef.current) clearInterval(googleCountdownRef.current);
    googleCountdownRef.current = setInterval(() => {
      setGoogleCodeCountdown(s => { if (s <= 1) { clearInterval(googleCountdownRef.current!); return 0; } return s - 1; });
    }, 1000);
  };

  // OTP state
  const [otpMode, setOtpMode] = useState(false);
  const [otpStep, setOtpStep] = useState<"email" | "code">("email");
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [otpError, setOtpError] = useState("");

  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(schema) });

  // ---------- The rainy window ----------
  const glass = useGlass();
  const { stage: passwordForm, spill: spillPassword } = useSpill<HTMLFormElement>();
  const { stage: codeForm, spill: spillCode } = useSpill<HTMLDivElement>();
  const CODE_FIELD = 'input[autocomplete="one-time-code"]';

  const emailValue = watch("email") || "";
  const passwordValue = watch("password") || "";
  const twoFactorValue = watch("twoFactorCode") || "";

  useEffect(() => {
    if (signedIn) return;
    if (pendingRedirectUser) glass.progress(0.4 + Math.min(newPass.length / 10, 1) * 0.4 + (newPass && newPass === newPassConfirm ? 0.2 : 0));
    else if (pendingGoogleCredential) glass.progress(0.4 + googleEmailCode.length * 0.1);
    else if (otpMode) glass.progress(otpStep === "code" ? 0.4 + otpCode.length * 0.1 : Math.min(otpEmail.length / 14, 1) * 0.4);
    else glass.progress(Math.min(emailValue.length / 14, 1) * 0.4 + Math.min(passwordValue.length / 8, 1) * 0.6);
  }, [glass, signedIn, pendingRedirectUser, newPass, newPassConfirm, pendingGoogleCredential, googleEmailCode, otpMode, otpStep, otpCode, otpEmail, emailValue, passwordValue]);

  // ---------- Redirect handling ----------
  const mobileRequest = sessionStorage.getItem("mobileSignInRequest");
  const redirectAfterLogin = (u: Pick<User, "role" | "permissions">) =>
    navigate(
      mobileRequest
        ? `/mobile-sign-in?request=${encodeURIComponent(mobileRequest)}`
        : getHomeRouteForRole(u.role, u.permissions),
      { replace: true }
    );

  /** True while this page is driving the sign-in, so the success scene is not cut short. */
  const signingInRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRedirectTimer = () => {
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
  };

  useEffect(() => () => clearRedirectTimer(), []);

  useEffect(() => {
    if (!user) return;
    if (!user.hasPassword) {
      setPendingRedirectUser(user);
      return;
    }
    // Someone who was already signed in before opening /login goes straight through.
    if (signingInRef.current) return;
    redirectAfterLogin(user);
  }, [navigate, user]);

  /** Plays the clearing scene, then leaves. The redirect does not wait for the animation. */
  const finishWithSuccess = (u: Pick<User, "role" | "permissions">) => {
    if (reduceMotion) {
      redirectAfterLogin(u);
      return;
    }

    setSignedIn(true);
    glass.succeed(t("loginGlassCleared"));
    clearRedirectTimer();
    redirectTimerRef.current = setTimeout(() => redirectAfterLogin(u), SUCCESS_REDIRECT_MS);
  };

  const onSubmit = async (values: LoginValues) => {
    setFormError("");
    setPasswordRejected(false);
    signingInRef.current = true;
    try {
      const u = await login(values.email, values.password, values.twoFactorCode);
      finishWithSuccess(u);
    } catch (error) {
      signingInRef.current = false;
      clearRedirectTimer();

      const status = isAxiosError(error) ? error.response?.status : undefined;

      if (status === 428) {
        // A code is being requested, not a rejection: keep what was typed.
        setRequiresCode(true);
        setCodeRefused(Boolean(values.twoFactorCode));
        setFormError(getErrorMessage(error, t("authFailed")));
        return;
      }

      if (status === 401) {
        setPasswordRejected(true);
        spillPassword(values.password.length);
        setValue("password", "");
        setFormError(t("loginGlassWrongPassword"));
        return;
      }

      // Network or server trouble: nothing is cleared.
      setFormError(getErrorMessage(error, t("authFailed")));
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setFormError("");
    setGoogleSubmitting(true);
    signingInRef.current = true;
    try {
      const u = await googleLogin(credential);
      if (!u.hasPassword) {
        setPendingRedirectUser(u);
      } else {
        finishWithSuccess(u);
      }
    } catch (error) {
      signingInRef.current = false;
      if (isAxiosError(error) && error.response?.status === 428) {
        setPendingGoogleCredential(credential);
        setGoogleCodeError("");
        setGoogleEmailCode("");
        startGoogleCountdown();
        return;
      }
      setFormError(
        getErrorMessage(error, ar ? "تعذر تسجيل الدخول عبر Google. حاول مرة أخرى." : "Unable to sign in with Google. Please try again.")
      );
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleGoogleCodeSubmit = async () => {
    setGoogleCodeError("");
    if (googleEmailCode.length !== 6) {
      setGoogleCodeError(ar ? "الرمز مكون من 6 أرقام" : "Code must be 6 digits");
      return;
    }
    setGoogleSubmitting(true);
    signingInRef.current = true;
    try {
      const u = await googleLogin(pendingGoogleCredential!, googleEmailCode.trim());
      setPendingGoogleCredential(null);
      if (!u.hasPassword) {
        setPendingRedirectUser(u);
      } else {
        finishWithSuccess(u);
      }
    } catch (error) {
      signingInRef.current = false;
      if (isAxiosError(error) && error.response) { spillCode(googleEmailCode.length, CODE_FIELD); setGoogleEmailCode(""); }
      setGoogleCodeError(getErrorMessage(error, ar ? "الرمز غير صحيح أو منتهي الصلاحية." : "Invalid or expired code."));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleSetPassword = async () => {
    setPassError("");
    const pwErr = validatePassword(newPass);
    if (pwErr) { setPassError(pwErr); return; }
    if (newPass !== newPassConfirm) { setPassError(ar ? "كلمتا المرور غير متطابقتين" : "Passwords do not match"); return; }
    setPassSaving(true);
    try {
      await authService.changePassword({ newPassword: newPass });
      redirectAfterLogin(pendingRedirectUser!);
    } catch (error) {
      setPassError(getErrorMessage(error, ar ? "تعذر حفظ كلمة المرور" : "Failed to save password"));
    } finally {
      setPassSaving(false);
    }
  };

  const handleOtpRequest = async () => {
    setOtpError("");
    if (!otpEmail.trim()) {
      setOtpError(ar ? "أدخل بريدك الإلكتروني" : "Enter your email address");
      return;
    }
    setOtpSubmitting(true);
    try {
      await authService.requestEmailOtp(otpEmail.trim());
      setOtpStep("code");
    } catch (error) {
      setOtpError(getErrorMessage(error, ar ? "تعذر إرسال الرمز، تحقق من البريد الإلكتروني." : "Failed to send code. Check your email."));
    } finally {
      setOtpSubmitting(false);
    }
  };

  const handleOtpVerify = async () => {
    setOtpError("");
    if (otpCode.length !== 6) {
      setOtpError(ar ? "الرمز مكون من 6 أرقام" : "Code must be 6 digits");
      return;
    }
    setOtpSubmitting(true);
    signingInRef.current = true;
    try {
      const u = await emailOtpLogin(otpEmail.trim(), otpCode.trim());
      finishWithSuccess(u);
    } catch (error) {
      signingInRef.current = false;
      if (isAxiosError(error) && error.response) { spillCode(otpCode.length, CODE_FIELD); setOtpCode(""); }
      setOtpError(getErrorMessage(error, ar ? "الرمز غير صحيح أو منتهي الصلاحية." : "Invalid or expired code."));
    } finally {
      setOtpSubmitting(false);
    }
  };

  // The layout shows the closing title; the form is already on its way out.
  if (pendingGoogleCredential) {
    return (
      <div ref={codeForm} className="relative">
        <h1>{ar ? "تحقق من بريدك الإلكتروني" : "Check your email"}</h1>
        <p className="glass-hint">
          {ar
            ? "أُرسل رمز من 6 أرقام إلى بريد حساب Google. اكتبه هنا لإتمام تسجيل الدخول."
            : "A 6-digit code was sent to your Google account email. Enter it here to finish signing in."}
        </p>
        <div className="glass-stack">
          <GlassCode autoFocus label={ar ? "رمز التحقق" : "Verification code"} value={googleEmailCode} error={googleCodeError} onChange={(code) => { setGoogleEmailCode(code); if (code) setGoogleCodeError(""); }} onEnter={() => void handleGoogleCodeSubmit()} />
          <button type="button" data-glass-submit="" disabled={googleSubmitting} onClick={() => void handleGoogleCodeSubmit()} className="glass-button">
            {googleSubmitting ? (ar ? "جارٍ التحقق…" : "Verifying…") : (ar ? "تحقق وسجّل الدخول" : "Verify and sign in")}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {googleCodeCountdown > 0
              ? <span>{ar ? `إعادة الإرسال بعد ${googleCodeCountdown}ث` : `Resend in ${googleCodeCountdown}s`}</span>
              : <button type="button" disabled={googleSubmitting} className="glass-link" onClick={() => { void handleGoogleCredential(pendingGoogleCredential!); }}>{ar ? "أعد إرسال الرمز" : "Resend code"}</button>}
            <button type="button" className="glass-link" onClick={() => { setPendingGoogleCredential(null); setGoogleEmailCode(""); setGoogleCodeError(""); if (googleCountdownRef.current) clearInterval(googleCountdownRef.current); }}>{ar ? "إلغاء" : "Cancel"}</button>
          </div>
        </div>
      </div>
    );
  }

  if (pendingRedirectUser) {
    return (
      <>
        <h1>{ar ? "أضف كلمة مرور لحسابك" : "Set a password"}</h1>
        <p className="glass-hint">
          {ar
            ? "يجب إضافة كلمة مرور لتأمين حسابك قبل المتابعة. بعدها يمكنك الدخول بها أو عبر Google."
            : "Your account needs a password before you continue. After that you can sign in with it or with Google."}
        </p>
        <div className="glass-stack">
          <div>
            <GlassField type="password" autoComplete="new-password" label={ar ? "كلمة المرور الجديدة" : "New password"} value={newPass} onChange={(e) => setNewPass(e.target.value)} />
            <PasswordStrengthBar value={newPass} language={language} />
          </div>
          <GlassField type="password" autoComplete="new-password" label={ar ? "تأكيد كلمة المرور" : "Confirm password"} value={newPassConfirm} onChange={(e) => setNewPassConfirm(e.target.value)} error={passError || undefined} />
          <button type="button" disabled={passSaving} onClick={() => void handleSetPassword()} className="glass-button">
            {passSaving ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "حفظ كلمة المرور" : "Save password")}
          </button>
        </div>
      </>
    );
  }

  const onCodeStep = otpMode && otpStep === "code";

  return (
    <>
      <Seo
        title={seoText(language, "Login", "تسجيل الدخول")}
        description={seoText(
          language,
          `Sign in to manage your ${SITE_NAME} profile and applications.`,
          `سجّل الدخول لإدارة ملفك وطلباتك في ${SITE_NAME}.`
        )}
        noIndex
      />
      <h1>{onCodeStep ? (ar ? "اكتب الرمز" : "Enter the code") : t("loginGlassWelcome")}</h1>

      {onCodeStep ? null : (
        <div className="glass-tabs">
          <button type="button" aria-pressed={!otpMode} onClick={() => { setOtpMode(false); setFormError(""); setOtpError(""); }}>{ar ? "كلمة المرور" : "Password"}</button>
          <button type="button" aria-pressed={otpMode} onClick={() => { setOtpMode(true); setOtpStep("email"); setFormError(""); setOtpError(""); }}>{ar ? "رمز التحقق" : "Email code"}</button>
        </div>
      )}

      {!otpMode ? (
        <form ref={passwordForm} noValidate onSubmit={handleSubmit(onSubmit)}>
          <GlassField type="email" autoComplete="email" placeholder=" " label={t("email")} error={errors.email ? (ar ? "اكتب بريدًا إلكترونيًا صحيحًا" : "Enter a valid email address") : undefined} {...register("email")} />
          <div className={passwordRejected ? "glass-late" : ""}>
            <GlassField type="password" autoComplete="current-password" label={t("password")} error={errors.password ? (ar ? "كلمة المرور 6 أحرف على الأقل" : "Passwords have at least 6 characters") : requiresCode ? undefined : formError || undefined} {...register("password", { onChange: () => { if (formError) { setFormError(""); setPasswordRejected(false); } } })} />
          </div>

          {requiresCode ? (
            <>
              <GlassCode autoFocus label={ar ? "الرمز المرسل إلى بريدك" : "Code sent to your email"} value={twoFactorValue} error={codeRefused ? formError || undefined : undefined} hint={codeRefused ? undefined : formError} onChange={(code) => setValue("twoFactorCode", code)} />
              <button type="button" disabled={isSubmitting} className="glass-link justify-self-start" onClick={() => { setRequiresCode(false); setValue("twoFactorCode", ""); setFormError(""); }}>
                {ar ? "العودة لبيانات الدخول أو طلب رمز آخر" : "Back to sign-in details or request another code"}
              </button>
            </>
          ) : (
            <Link to="/forgot-password" className="glass-link justify-self-start">{ar ? "نسيت كلمة المرور؟" : "Forgot password?"}</Link>
          )}
          <button type="submit" data-glass-submit="" disabled={isSubmitting} className="glass-button">{isSubmitting ? t("signingIn") : t("login")}</button>
        </form>
      ) : otpStep === "email" ? (
        <div className="glass-stack">
          <GlassField type="email" autoComplete="email" placeholder=" " label={t("email")} value={otpEmail} error={otpError || undefined} onChange={(e) => { setOtpEmail(e.target.value); setOtpError(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void handleOtpRequest(); } }} />
          <button type="button" disabled={otpSubmitting} onClick={() => void handleOtpRequest()} className="glass-button">
            {otpSubmitting ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "إرسال رمز التحقق" : "Send code")}
          </button>
        </div>
      ) : (
        <div ref={codeForm} className="glass-stack">
          <p className="glass-hint !mt-0">{ar ? "أرسلنا رمزًا من 6 أرقام إلى " : "We sent a 6-digit code to "}<bdi className="font-bold">{otpEmail}</bdi></p>
          <GlassCode autoFocus label={ar ? "رمز التحقق" : "Verification code"} value={otpCode} error={otpError} onChange={(code) => { setOtpCode(code); if (code) setOtpError(""); }} onEnter={() => void handleOtpVerify()} />
          <button type="button" data-glass-submit="" disabled={otpSubmitting} onClick={() => void handleOtpVerify()} className="glass-button">
            {otpSubmitting ? (ar ? "جارٍ التحقق…" : "Verifying…") : (ar ? "تحقق وسجّل الدخول" : "Verify and sign in")}
          </button>
          <button type="button" className="glass-link justify-self-start" onClick={() => { setOtpStep("email"); setOtpCode(""); setOtpError(""); }}>{ar ? "تغيير البريد أو إعادة الإرسال" : "Change email or resend code"}</button>
        </div>
      )}

      {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
        <>
          <div className="glass-or">{ar ? "أو" : "or"}</div>
          <GoogleSignInButton language={language} onCredential={handleGoogleCredential} />
        </>
      ) : null}
      {googleSubmitting ? <p className="glass-hint text-center">{ar ? "جارٍ تسجيل الدخول عبر Google…" : "Signing in with Google…"}</p> : null}
      {otpMode && formError ? <p role="alert" className="glass-error">{formError}</p> : null}

      <IdentityLogin />
      <p className="mt-5 text-center text-base">{t("registerPrompt")}{" "}<Link to="/register" className="glass-link">{t("register")}</Link></p>
    </>
  );
};
