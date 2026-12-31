import {useEffect, useRef, useState, type FormEvent} from 'react';
import {useNavigate} from 'react-router-dom';
import {api} from '../../lib/api';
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
    } catch (e) {if (owner.current === id) setError(getErrorMessage(e, text('رمز غير صحيح أو منتهي الصلاحية.', 'Invalid or expired code.')));}
    finally {if (owner.current === id) setBusy(false);}
  };

  return <section className="panel mx-auto max-w-lg p-8">
    <h1 className="text-2xl font-semibold">{text('تأكيد البريد لإتمام إنشاء حسابك', 'Verify your email to finish signing up')}</h1>
    <p className="mt-4 text-slate-600">{text('تأكيد لمرة واحدة عند إنشاء الحساب.', 'This is a one-time step when creating your account.')}</p>
    <p className="mt-2 font-semibold" dir="ltr">{user?.email}</p>
    {notice && <p role="status" className="mt-4 text-emerald-700">{notice}</p>}
    {error && <p role="alert" className="mt-4 text-rose-700">{error}</p>}
    <form onSubmit={confirm} className="mt-6 space-y-4">
      <label className="block"><span>{text('رمز التأكيد', 'Verification code')}</span><input aria-label={text('رمز التأكيد', 'Verification code')} className="input mt-2 w-full" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} disabled={busy}/></label>
      <button className="w-full rounded-full bg-brand-900 px-5 py-3 font-semibold text-white" disabled={busy} type="submit">{busy ? text('جارٍ المعالجة...', 'Please wait...') : text('تأكيد وإنهاء التسجيل', 'Verify and finish signup')}</button>
    </form>
    <button className="mt-4 font-semibold text-brand-700" type="button" disabled={busy || remaining > 0} onClick={() => void request()}>{remaining > 0 ? text(`إعادة الإرسال بعد ${remaining} ثانية`, `Resend in ${remaining}s`) : text('إعادة إرسال الرمز', 'Resend code')}</button>
    <button className="mt-5 block text-slate-600" type="button" disabled={busy} onClick={logout}>{text('الخروج واستكمال التسجيل لاحقًا', 'Sign out and finish signup later')}</button>
  </section>;
};
