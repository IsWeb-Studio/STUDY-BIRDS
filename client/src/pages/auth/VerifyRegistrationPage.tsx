import {useEffect, useRef, useState, type FormEvent} from 'react';
import {isAxiosError} from 'axios';
import {useNavigate} from 'react-router-dom';
import {api} from '../../lib/api';
import {GlassCode} from '../../components/auth/glass/GlassField';
import {useGlass} from '../../components/auth/glass/GlassAuthLayout';
import {useSpill} from '../../components/auth/glass/useSpill';
import {useAuth} from '../../hooks/useAuth';
import {useLanguage} from '../../hooks/useLanguage';
import {getHomeRouteForRole} from '../../utils/roleHome';
import {getErrorMessage} from '../../utils/errors';

export const VerifyRegistrationPage = () => {
  const {user, refreshSession, logout} = useAuth();
  const {language} = useLanguage();
  const navigate = useNavigate();
  const text = (ar: string, en: string) => language === 'ar' ? ar : en;
  const [code, setCode] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const {stage, spill} = useSpill<HTMLFormElement>(), glass = useGlass();
  useEffect(() => glass.progress(0.4 + code.length * 0.1), [glass, code]);
  const [busy, setBusy] = useState(false), [remaining, setRemaining] = useState(0);
  const requested = useRef(''), owner = useRef(user?._id);
  owner.current = user?._id;
  const pending = user?.registrationPending === true && !user.emailVerified;

  const request = async () => {
    const id = user?._id;
    setBusy(true); setError('');
    try {
      const result = await api.post<{emailVerified?: boolean}>('/mobile-security/email/request');
      if (owner.current !== id) return;
      if (result.data.emailVerified === true) {await refreshSession(); return;}
      setRemaining(60);
      setNotice(text('أرسلنا رمزًا إلى بريدك، صالحًا لمدة 10 دقائق.', 'We sent a code to your email. It is valid for 10 minutes.'));
    } catch (e) {
      if (owner.current === id) {
        setError(getErrorMessage(e, text('تعذر إرسال الرمز. حاول مجددًا.', 'Unable to send the code. Please retry.')));
        // A previous tab or app may have already sent this account a code.
        if ((e as {response?: {status?: number}})?.response?.status === 429) setRemaining(60);
      }
    } finally {if (owner.current === id) setBusy(false);}
  };

  useEffect(() => {
    if (user && !pending) {navigate(getHomeRouteForRole(user.role, user.permissions), {replace:true}); return;}
    if (user && requested.current !== user._id) {requested.current = user._id; void request();}
  }, [user?._id, pending]);
  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {setError(text('أدخل رمزًا من 6 أرقام.', 'Enter a six-digit code.')); return;}
    const id = user?._id;
    setBusy(true); setError('');
    try {
      const result = await api.post<{emailVerified?: boolean}>('/mobile-security/email/confirm', {code:code.trim()});
      if (owner.current !== id) return;
      if (result.data.emailVerified !== true) throw new Error(text('لم يكتمل التأكيد. حاول مجددًا.', 'Verification was not completed. Please retry.'));
      await refreshSession();
    } catch (e) {if (owner.current === id) {if (isAxiosError(e) && e.response) {spill(code.length, 'input[autocomplete="one-time-code"]'); setCode('');} setError(getErrorMessage(e, text('رمز غير صحيح أو منتهي الصلاحية.', 'Invalid or expired code.')));}}
    finally {if (owner.current === id) setBusy(false);}
  };

  return <>
    <h1>{text('أكّد بريدك لإتمام حسابك', 'Verify your email to finish signing up')}</h1>
    <p className="glass-hint">{text('تأكيد لمرة واحدة عند إنشاء الحساب.', 'This is a one-time step when creating your account.')} <bdi className="font-bold">{user?.email}</bdi></p>
    <form ref={stage} onSubmit={confirm}>
      <GlassCode label={text('رمز التأكيد', 'Verification code')} value={code} hint={notice || undefined} error={error || undefined} onChange={value => { setCode(value); if (value) setError(''); }} />
      <button data-glass-submit="" className="glass-button" disabled={busy} type="submit">{busy ? text('لحظة…', 'Please wait…') : text('تأكيد وإنهاء التسجيل', 'Verify and finish signup')}</button>
    </form>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <button className="glass-link disabled:no-underline" type="button" disabled={busy || remaining > 0} onClick={() => void request()}>{remaining > 0 ? text(`إعادة الإرسال بعد ${remaining} ثانية`, `Resend in ${remaining}s`) : text('إعادة إرسال الرمز', 'Resend code')}</button>
      <button className="glass-link" type="button" disabled={busy} onClick={logout}>{text('الخروج واستكمال التسجيل لاحقًا', 'Sign out and finish signup later')}</button>
    </div>
  </>;
};
