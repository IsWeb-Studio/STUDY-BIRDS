import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { GlassCode, GlassField } from "../../components/auth/glass/GlassField";
import { useGlass } from "../../components/auth/glass/GlassAuthLayout";
import { useSpill } from "../../components/auth/glass/useSpill";
import { PasswordStrengthBar, validatePassword } from "../../components/forms/PasswordStrengthBar";
import { useLanguage } from "../../hooks/useLanguage";
import { isAxiosError } from "axios";
import { api } from "../../lib/api";
import { getErrorMessage } from "../../utils/errors";
import { Seo } from "../../components/seo/Seo";

export const ForgotPasswordPage = () => {
  const { language } = useLanguage();
  const text = (ar: string, en: string) => language === "ar" ? ar : en;
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const glass = useGlass(), { stage, spill } = useSpill<HTMLFormElement>();
  useEffect(() => { glass.progress(step === "done" ? 1 : step === "email" ? Math.min(email.length / 14, 1) * 0.35 : 0.35 + code.length * 0.05 + Math.min(password.length / 10, 1) * 0.2 + (repeat && repeat === password ? 0.15 : 0)); }, [glass, step, email, code, password, repeat]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (step === "code" && password !== repeat) { setError(text("كلمتا المرور غير متطابقتين", "Passwords do not match")); return; }
    if (step === "code") { const pwErr = validatePassword(password); if (pwErr) { setError(pwErr); return; } }
    setBusy(true);
    try {
      if (step === "email") {
        await api.post("/mobile-security/reset/request", { email: email.trim() });
        setStep("code");
      } else {
        await api.post("/mobile-security/reset/confirm", { email: email.trim(), code, password });
        setPassword(""); setRepeat(""); setStep("done");
      }
    } catch (e) { if (step === "code" && isAxiosError(e) && e.response) { spill(code.length, 'input[autocomplete="one-time-code"]'); setCode(""); } setError(getErrorMessage(e, text("تعذر إكمال الطلب. حاول مجددًا.", "Unable to complete the request. Try again."))); }
    finally { setBusy(false); }
  };
  return <>
    <Seo title={text("استعادة كلمة المرور", "Reset password")} description="Study Birds account security" noIndex />
    <h1>{step === "email" ? text("نسيت كلمة المرور؟", "Forgot your password?") : step === "code" ? text("اختر كلمة جديدة", "Choose a new password") : text("تم التغيير", "Password changed")}</h1>
    <p className="glass-hint">{step === "email" ? text("أدخل بريد حسابك لنرسل لك رمز الاستعادة.", "Enter your account email and we'll send a reset code.") : step === "code" ? text("إذا كان البريد مسجلًا، ستصلك رسالة برمز صالح لمدة 10 دقائق.", "If this email is registered, a code valid for 10 minutes will arrive.") : text("سجّل الدخول بكلمتك الجديدة.", "Sign in with your new password.")}</p>
    {step !== "done" ? <form ref={stage} onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-4">
        <GlassField label={text("البريد الإلكتروني", "Email")} type="email" autoComplete="email" placeholder=" " value={email} readOnly={step === "code"} onChange={e => setEmail(e.target.value)} required error={step === "email" ? error || undefined : undefined} />
        {step === "code" ? <>
          <GlassCode autoFocus label={text("رمز التحقق", "Verification code")} value={code} onChange={setCode} />
          <div><GlassField label={text("كلمة المرور الجديدة", "New password")} type="password" autoComplete="new-password" minLength={8} maxLength={200} value={password} onChange={e => setPassword(e.target.value)} required /><PasswordStrengthBar value={password} language={language} /></div>
          <GlassField label={text("تأكيد كلمة المرور", "Confirm password")} type="password" autoComplete="new-password" minLength={8} value={repeat} onChange={e => setRepeat(e.target.value)} required />
          {error ? <p role="alert" className="glass-error !mt-0">{error}</p> : null}
        </> : null}
        <button data-glass-submit="" className="glass-button">{busy ? text("لحظة…", "Please wait…") : step === "email" ? text("إرسال رمز الاستعادة", "Send reset code") : text("حفظ كلمة المرور", "Save password")}</button>
        {step === "code" ? <button type="button" className="glass-link justify-self-start" onClick={() => { setStep("email"); setCode(""); setError(""); }}>{text("تغيير البريد أو طلب رمز آخر", "Change email or request another code")}</button> : null}
      </fieldset>
    </form> : null}
    {step === "done" ? <Link to="/login" className="glass-button mt-6">{text("تسجيل الدخول", "Sign in")}</Link> : <p className="mt-5 text-center text-base"><Link to="/login" className="glass-link">{text("العودة لتسجيل الدخول", "Back to sign in")}</Link></p>}
  </>;
};
