import { IdentityLogin } from "../../components/auth/IdentityLogin";
import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { FoggedGlass, type FoggedGlassHandle } from "../../components/auth/FoggedGlass";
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

/** How clear the glass gets once each field is filled in. */
const EMAIL_MAX_REVEAL = 0.45;
const PASSWORD_MAX_REVEAL = 0.75;
const SUCCESS_REDIRECT_MS = 1250;

type GlassFieldProps = {
  label: string;
  error?: string;
  children: ReactNode;
};

const GlassField = ({ label, error, children }: GlassFieldProps) => (
  <div>
    <span className="mb-1.5 block text-sm font-semibold text-brand-900">{label}</span>
    {children}
    {error ? (
      <span role="alert" className="mt-1.5 block text-sm font-semibold text-rose-700">
        {error}
      </span>
    ) : null}
  </div>
);

type GlassSceneProps = {
  ar: boolean;
  reduceMotion: boolean;
  onGlassReady: (handle: FoggedGlassHandle) => void;
  children: ReactNode;
};

/**
 * Declared at module scope on purpose: defining it inside LoginPage would make it a new
 * component type on every render, remounting the canvas and losing the fog state.
 */
const GlassScene = ({ ar, reduceMotion, onGlassReady, children }: GlassSceneProps) => (
  <section className="relative isolate min-h-[calc(100svh-4rem)] w-full overflow-hidden bg-brand-900">
    <picture>
      <source media="(max-width: 767px)" srcSet="/design/graduates-mobile.webp" />
      <img
        src="/design/graduates.webp"
        alt=""
        aria-hidden="true"
        /* React 18 only forwards the lowercase DOM attribute. */
        {...{ fetchpriority: "high" }}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
      />
    </picture>

    <FoggedGlass
      src="/design/graduates.webp"
      mobileSrc="/design/graduates-mobile.webp"
      wipeSide={ar ? "left" : "right"}
      reduceMotion={reduceMotion}
      onReady={onGlassReady}
    />

    <div className="container-shell relative z-10 flex min-h-[calc(100svh-4rem)] items-center py-10">
      {/* me-auto keeps the form on the inline-start side: left in English, right in Arabic. */}
      <div className="relative w-full md:w-[27rem] md:me-auto">
        {/* A soft, edgeless wash rather than a card, so wiped glass stays readable. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-8 -inset-y-10 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.82)_0%,rgba(255,255,255,0.62)_52%,rgba(255,255,255,0)_78%)]"
        />
        <div className="relative p-2 sm:p-4">{children}</div>
      </div>
    </div>
  </section>
);

const glassInputClass = (invalid?: boolean) =>
  [
    "w-full rounded-xl border bg-white/70 px-4 py-3 text-base text-brand-900 outline-none backdrop-blur-sm",
    "placeholder:text-slate-500 focus:border-brand-700 focus:ring-2 focus:ring-brand-700/40",
    invalid ? "border-rose-500" : "border-white/80",
  ].join(" ");

export const LoginPage = () => {
  const navigate = useNavigate();
  const { login, googleLogin, emailOtpLogin, user } = useAuth();
  const { t, language } = useLanguage();
  const reduceMotion = Boolean(useReducedMotion());
  const ar = language === "ar";

  const [showPassword, setShowPassword] = useState(false);
  const [requiresCode, setRequiresCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [passwordRejected, setPasswordRejected] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  // Set-password modal after Google login
  const [pendingRedirectUser, setPendingRedirectUser] = useState<import("../../types").User | null>(null);
  const [newPass, setNewPass] = useState("");
  const [newPassConfirm, setNewPassConfirm] = useState("");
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

  // ---------- Fogged glass ----------
  const glassRef = useRef<FoggedGlassHandle | null>(null);
  const handleGlassReady = useCallback((handle: FoggedGlassHandle) => {
    glassRef.current = handle;
  }, []);

  const emailValue = watch("email") || "";
  const passwordValue = watch("password") || "";

  useEffect(() => {
    if (signedIn || passwordRejected) {
      return;
    }

    const emailReveal = Math.min(emailValue.length / 18, 1) * EMAIL_MAX_REVEAL;
    const passwordReveal = emailValue.length
      ? EMAIL_MAX_REVEAL + Math.min(passwordValue.length / 10, 1) * (PASSWORD_MAX_REVEAL - EMAIL_MAX_REVEAL)
      : 0;

    glassRef.current?.setReveal(Math.max(emailReveal, passwordReveal));
  }, [emailValue, passwordValue, passwordRejected, signedIn]);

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
    glassRef.current?.clear();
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
        setFormError(getErrorMessage(error, t("authFailed")));
        return;
      }

      if (status === 401) {
        setPasswordRejected(true);
        setValue("password", "");
        glassRef.current?.refog();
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
      setOtpError(getErrorMessage(error, ar ? "الرمز غير صحيح أو منتهي الصلاحية." : "Invalid or expired code."));
    } finally {
      setOtpSubmitting(false);
    }
  };

  // ---------- Scene ----------
  const sceneProps = { ar, reduceMotion, onGlassReady: handleGlassReady };

  const headingClass = "ticket-font text-3xl font-bold text-brand-900 sm:text-4xl";

  if (signedIn) {
    return (
      <GlassScene {...sceneProps}>
        <p role="status" className={headingClass}>
          {t("loginGlassCleared")}
        </p>
      </GlassScene>
    );
  }

  if (pendingGoogleCredential) {
    return (
      <GlassScene {...sceneProps}>
        <h1 className={headingClass}>{ar ? "تحقق من بريدك الإلكتروني" : "Verify your email"}</h1>
        <p className="mt-2 text-sm font-medium text-brand-900/80">
          {ar
            ? "أُرسل رمز تحقق مكون من 6 أرقام إلى بريد حساب Google. أدخله أدناه لإتمام تسجيل الدخول."
            : "A 6-digit verification code was sent to your Google account email. Enter it below to complete sign-in."}
        </p>
        <div className="mt-6 space-y-4">
          <GlassField label={ar ? "رمز التحقق" : "Verification Code"} error={googleCodeError}>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={googleEmailCode}
              onChange={e => setGoogleEmailCode(e.target.value.replace(/\D/g, ""))}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void handleGoogleCodeSubmit(); } }}
              className={glassInputClass(Boolean(googleCodeError))}
            />
          </GlassField>
          <button
            type="button"
            disabled={googleSubmitting}
            onClick={() => void handleGoogleCodeSubmit()}
            className="w-full rounded-xl bg-brand-900 px-5 py-3 font-semibold text-white disabled:opacity-60"
          >
            {googleSubmitting ? (ar ? "جارٍ التحقق..." : "Verifying...") : (ar ? "تحقق وسجّل الدخول" : "Verify & Sign In")}
          </button>
          <div className="flex items-center gap-4 text-sm">
            {googleCodeCountdown > 0
              ? <span className="text-brand-900/70">{ar ? `إعادة الإرسال بعد ${googleCodeCountdown}ث` : `Resend in ${googleCodeCountdown}s`}</span>
              : <button type="button" disabled={googleSubmitting} className="font-semibold text-brand-700 underline"
                  onClick={() => { void handleGoogleCredential(pendingGoogleCredential!); }}>
                  {ar ? "أعد إرسال الرمز" : "Resend code"}
                </button>}
            <button
              type="button"
              className="text-brand-900/70 underline"
              onClick={() => { setPendingGoogleCredential(null); setGoogleEmailCode(""); setGoogleCodeError(""); if (googleCountdownRef.current) clearInterval(googleCountdownRef.current); }}
            >
              {ar ? "إلغاء" : "Cancel"}
            </button>
          </div>
        </div>
      </GlassScene>
    );
  }

  if (pendingRedirectUser) {
    return (
      <GlassScene {...sceneProps}>
        <h1 className={headingClass}>{ar ? "أضف كلمة مرور لحسابك" : "Set a password for your account"}</h1>
        <p className="mt-2 text-sm font-medium text-brand-900/80">
          {ar
            ? "يجب إضافة كلمة مرور لتأمين حسابك قبل المتابعة. ستتمكن لاحقًا من الدخول بكلمة المرور أو عبر Google."
            : "You must set a password to secure your account before continuing. You can later sign in with your password or Google."}
        </p>
        <div className="mt-6 space-y-4">
          {passError ? (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50/90 px-4 py-3 text-sm font-semibold text-rose-700">{passError}</div>
          ) : null}
          <div>
            <GlassField label={ar ? "كلمة المرور الجديدة" : "New password"}>
              <input
                type="password"
                autoComplete="new-password"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                className={glassInputClass()}
              />
            </GlassField>
            <PasswordStrengthBar value={newPass} language={language} />
          </div>
          <GlassField label={ar ? "تأكيد كلمة المرور" : "Confirm password"}>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassConfirm}
              onChange={e => setNewPassConfirm(e.target.value)}
              className={glassInputClass()}
            />
          </GlassField>
          <button
            type="button"
            disabled={passSaving}
            onClick={() => void handleSetPassword()}
            className="w-full rounded-xl bg-brand-900 px-5 py-3 font-semibold text-white disabled:opacity-60"
          >
            {passSaving ? (ar ? "جارٍ الحفظ..." : "Saving...") : (ar ? "حفظ كلمة المرور" : "Save password")}
          </button>
        </div>
      </GlassScene>
    );
  }

  return (
    <GlassScene {...sceneProps}>
      <Seo
        title={seoText(language, "Login", "تسجيل الدخول")}
        description={seoText(
          language,
          `Sign in to manage your ${SITE_NAME} profile and applications.`,
          `سجّل الدخول لإدارة ملفك وطلباتك في ${SITE_NAME}.`
        )}
        noIndex
      />
      <h1 className={headingClass}>{t("loginGlassWelcome")}</h1>

      {/* Toggle between password and OTP */}
      <div className="mt-5 flex overflow-hidden rounded-xl border border-white/80 bg-white/60 text-sm font-semibold">
        <button
          type="button"
          onClick={() => { setOtpMode(false); setFormError(""); setOtpError(""); }}
          className={`flex-1 py-2.5 transition-colors ${!otpMode ? "bg-brand-900 text-white" : "text-brand-900 hover:bg-white/60"}`}
        >
          {ar ? "كلمة المرور" : "Password"}
        </button>
        <button
          type="button"
          onClick={() => { setOtpMode(true); setOtpStep("email"); setFormError(""); setOtpError(""); }}
          className={`flex-1 py-2.5 transition-colors ${otpMode ? "bg-brand-900 text-white" : "text-brand-900 hover:bg-white/60"}`}
        >
          {ar ? "رمز التحقق" : "OTP Code"}
        </button>
      </div>

      {!otpMode ? (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5">
          <GlassField label={t("email")} error={errors.email?.message}>
            <input type="email" autoComplete="email" {...register("email")} className={glassInputClass(Boolean(errors.email))} />
          </GlassField>

          <GlassField label={t("password")} error={errors.password?.message || formError || undefined}>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                {...register("password")}
                className={`${glassInputClass(Boolean(errors.password) || Boolean(formError))} pe-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={
                  showPassword
                    ? (ar ? "إخفاء كلمة المرور" : "Hide password")
                    : (ar ? "إظهار كلمة المرور" : "Show password")
                }
                className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-brand-900/70 hover:text-brand-900"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </GlassField>

          <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
            <Link to="/forgot-password" className="font-semibold text-brand-700 underline">
              {ar ? "نسيت كلمة المرور؟" : "Forgot password?"}
            </Link>
          </div>

          {requiresCode ? (
            <GlassField label={ar ? "رمز التحقق المرسل إلى بريدك" : "Verification code sent to your email"}>
              <input
                inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required
                {...register("twoFactorCode")}
                className={glassInputClass()}
              />
            </GlassField>
          ) : null}
          {requiresCode ? (
            <button type="button" disabled={isSubmitting} className="text-sm font-semibold text-brand-700 underline"
              onClick={() => { setRequiresCode(false); setValue("twoFactorCode", ""); setFormError(""); }}>
              {ar ? "العودة لبيانات الدخول أو طلب رمز آخر" : "Back to sign-in details or request another code"}
            </button>
          ) : null}
          <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-brand-900 px-5 py-3 font-semibold text-white disabled:opacity-60">
            {isSubmitting ? t("signingIn") : t("login")}
          </button>
        </form>
      ) : (
        <div className="mt-6 space-y-5">
          {otpError ? (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50/90 px-4 py-3 text-sm font-semibold text-rose-700">{otpError}</div>
          ) : null}

          {otpStep === "email" ? (
            <>
              <GlassField label={t("email")}>
                <input
                  type="email"
                  value={otpEmail}
                  onChange={e => setOtpEmail(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void handleOtpRequest(); } }}
                  className={glassInputClass()}
                />
              </GlassField>
              <button
                type="button"
                disabled={otpSubmitting}
                onClick={() => void handleOtpRequest()}
                className="w-full rounded-xl bg-brand-900 px-5 py-3 font-semibold text-white disabled:opacity-60"
              >
                {otpSubmitting
                  ? (ar ? "جارٍ الإرسال..." : "Sending...")
                  : (ar ? "إرسال رمز التحقق" : "Send Verification Code")}
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-brand-900/80">
                {ar ? `تم إرسال رمز مكون من 6 أرقام إلى ${otpEmail}` : `A 6-digit code was sent to ${otpEmail}`}
              </p>
              <GlassField label={ar ? "رمز التحقق" : "Verification Code"}>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void handleOtpVerify(); } }}
                  className={glassInputClass()}
                />
              </GlassField>
              <button
                type="button"
                disabled={otpSubmitting}
                onClick={() => void handleOtpVerify()}
                className="w-full rounded-xl bg-brand-900 px-5 py-3 font-semibold text-white disabled:opacity-60"
              >
                {otpSubmitting
                  ? (ar ? "جارٍ التحقق..." : "Verifying...")
                  : (ar ? "تحقق وسجّل الدخول" : "Verify & Sign In")}
              </button>
              <button type="button" className="text-sm font-semibold text-brand-700 underline"
                onClick={() => { setOtpStep("email"); setOtpCode(""); setOtpError(""); }}>
                {ar ? "تغيير البريد الإلكتروني أو إعادة الإرسال" : "Change email or resend code"}
              </button>
            </>
          )}
        </div>
      )}

      {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
        <>
          <div className="my-6 flex items-center gap-4 text-xs uppercase tracking-[0.2em] text-brand-900/70">
            <div className="h-px flex-1 bg-brand-900/20" />
            <span>{ar ? "أو" : "Or"}</span>
            <div className="h-px flex-1 bg-brand-900/20" />
          </div>
          <GoogleSignInButton language={language} onCredential={handleGoogleCredential} />
        </>
      ) : null}
      {googleSubmitting ? (
        <p className="mt-3 text-center text-sm font-medium text-brand-900/80">
          {ar ? "جارٍ تسجيل الدخول عبر Google..." : "Signing in with Google..."}
        </p>
      ) : null}

      <IdentityLogin />
      <p className="mt-5 text-center text-sm font-medium text-brand-900">
        {t("registerPrompt")}{" "}
        <Link to="/register" className="font-bold text-brand-700 underline">
          {t("register")}
        </Link>
      </p>
    </GlassScene>
  );
};
