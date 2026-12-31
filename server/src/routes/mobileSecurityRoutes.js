const express = require('express');
const { passwordError } = require('../utils/passwordPolicy');
const crypto = require('node:crypto');
const User = require('../models/User');
const { Session, EmailCode } = require('../models/MobileWorkspace');
const { protect } = require('../middleware/authMiddleware');
const { getEmailClient, isMailerConfigured, sendContactEmail } = require('../utils/mailer');
const run = require('../utils/asyncHandler');
const router = express.Router();
const digest = (value) => crypto.createHmac('sha256', process.env.JWT_SECRET || 'dev').update(value).digest('hex');
const fail = (res, message, status = 400) => { res.status(status); throw new Error(message); };
const buckets = new Map();
function throttle(req, res, next) {
  if (req.method === 'GET') return next();
  const now = Date.now(); const key = req.ip;
  for (const [ip, value] of buckets) if (now > value.until) buckets.delete(ip);
  const bucket = buckets.get(key) || { count: 0, until: now + 15 * 60 * 1000 };
  if (++bucket.count > 30) return res.status(429).json({ message: 'محاولات كثيرة. حاول بعد 15 دقيقة.' });
  buckets.set(key, bucket); next();
}
router.use(throttle);
const { sendCode, consume } = require('../utils/mobileEmailCodes');
router.post('/reset/request', run(async (req, res) => {
  const emailClient = getEmailClient(req);
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!isMailerConfigured(emailClient)) fail(res, 'إرسال البريد غير مهيأ على السيرفر.', 503);
  const user = await User.findOne({ email, isActive: true });
  if (user) await sendCode(user, 'reset', res, emailClient);
  res.json({ message: 'إذا كان البريد مسجلاً، ستصلك رسالة تحتوي على رمز الاستعادة.' });
}));
router.post('/reset/confirm', run(async (req, res) => {
  if (typeof req.body.password !== 'string' || req.body.password.length < 8 || req.body.password.length > 200) fail(res, 'كلمة المرور يجب ألا تقل عن 8 أحرف');
  if (Buffer.byteLength(req.body.password, 'utf8') > 72) fail(res, 'كلمة المرور طويلة جدًا. استخدم كلمة مرور أقصر.');
  const weakPassword = passwordError(req.body.password);
  if (weakPassword) fail(res, weakPassword);
  const user = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase(), isActive: true });
  await consume(user, 'reset', req.body.code, res);
  user.password = req.body.password; user.passwordChangedAt = new Date(); user.tokenVersion = (user.tokenVersion || 0) + 1; await user.save();
  await Session.updateMany({ user: user._id }, { $set: { revoked: true } });
  res.json({ message: 'تم تغيير كلمة المرور. سجّل الدخول مجدداً.' });
}));
router.use(protect);
const notificationCategories = ['payments', 'admission', 'documents', 'consultations', 'visa', 'support', 'announcements', 'community'];
const preferenceResponse = (values) => ({
  ...Object.fromEntries(notificationCategories.map(key => [key, values?.get(key) ?? true])),
  _initialized: values !== undefined,
});
router.get('/notification-preferences', run(async (req, res) => {
  res.json(preferenceResponse(req.user.notificationPreferences));
}));
router.put('/notification-preferences', run(async (req, res) => {
  const entries = Object.entries(req.body);
  if (!entries.length || entries.some(([key, value]) => !notificationCategories.includes(key) || typeof value !== 'boolean')) {
    return res.status(400).json({ message: 'Invalid notification preferences.' });
  }
  const user = await User.findByIdAndUpdate(req.user._id, { $set: Object.fromEntries(entries.map(([key, value]) => [`notificationPreferences.${key}`, value])) }, { new: true });
  res.json(preferenceResponse(user.notificationPreferences));
}));
router.get('/two-factor', run(async (req, res) => res.json({ enabled: req.user.twoFactorEnabled === true })));
router.post('/two-factor/request', run(async (req, res) => {
  const user = await User.findById(req.user._id);
  await sendCode(user, 'security', res, getEmailClient(req)); res.json({ message: 'تم إرسال رمز تأكيد تغيير إعدادات الأمان.' });
}));
router.post('/two-factor/confirm', run(async (req, res) => {
  if (typeof req.body.enabled !== 'boolean') fail(res, 'Invalid security setting');
  await consume(req.user, 'security', req.body.code, res);
  await User.updateOne({ _id: req.user._id }, { $set: { twoFactorEnabled: req.body.enabled, emailVerified: true } });
  res.json({ enabled: req.body.enabled });
}));
router.post('/two-factor/disable', run(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { twoFactorEnabled: false } });
  res.json({ enabled: false });
}));
router.post('/email/request', run(async (req, res) => {
  if (req.user.emailVerified) return res.json({ emailVerified: true, alreadyVerified: true });
  await sendCode(req.user, 'verify', res, getEmailClient(req)); res.json({ message: 'تم إرسال رمز التحقق إلى بريدك.' });
}));
router.post('/email/confirm', run(async (req, res) => {
  await consume(req.user, 'verify', req.body.code, res);
  await User.updateOne({ _id: req.user._id }, { $set: { emailVerified: true, registrationPending: false } }); res.json({ emailVerified: true, registrationPending: false });
}));
router.post('/email/change/request', run(async (req, res) => {
  const emailClient = getEmailClient(req);
  if (!isMailerConfigured(emailClient)) fail(res, 'إرسال البريد غير مهيأ على السيرفر.', 503);
  const newEmail = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) fail(res, 'بريد إلكتروني غير صالح');
  if (newEmail === req.user.email) fail(res, 'البريد الجديد هو نفس البريد الحالي');
  if (await User.exists({ email: newEmail, _id: { $ne: req.user._id } })) fail(res, 'هذا البريد مستخدم من قِبل حساب آخر');
  const existing = await EmailCode.findOne({ user: req.user._id, purpose: 'email-change' });
  if (existing && Date.now() - existing.updatedAt.getTime() < 60000) fail(res, 'انتظر دقيقة قبل طلب رمز جديد', 429);
  const code = crypto.randomInt(100000, 1000000).toString();
  await EmailCode.findOneAndUpdate({ user: req.user._id, purpose: 'email-change' }, { $set: {
    email: newEmail, digest: digest(`${req.user._id}:email-change:${code}`),
    attempts: 0, expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  }}, { new: true, upsert: true });
  const brand = emailClient === 'web' ? 'Study Birds' : 'COVEY';
  await sendContactEmail({ to: newEmail, subject: `${brand} — تأكيد البريد الإلكتروني الجديد`, text: `رمز التحقق: ${code}\nصالح لمدة 10 دقائق. لا تشاركه مع أحد.`, client: emailClient, emailContent: { client: emailClient, title: 'تأكيد البريد الإلكتروني الجديد', code, bodyText: 'أدخل الرمز التالي لتأكيد بريدك الجديد. صالح لمدة 10 دقائق. لا تشاركه مع أحد.' } });
  res.json({ sent: true });
}));
router.post('/email/change/confirm', run(async (req, res) => {
  const code = String(req.body.code || '').trim();
  if (!/^\d{6}$/.test(code)) fail(res, 'أدخل الرمز المكون من 6 أرقام');
  const row = await EmailCode.findOneAndUpdate(
    { user: req.user._id, purpose: 'email-change', attempts: { $lt: 5 }, expiresAt: { $gt: new Date() } },
    { $inc: { attempts: 1 } }, { new: true });
  const wanted = digest(`${req.user._id}:email-change:${code}`);
  if (!row || row.digest !== wanted) fail(res, 'رمز غير صحيح أو منتهي الصلاحية');
  const newEmail = row.email;
  if (await User.exists({ email: newEmail, _id: { $ne: req.user._id } })) {
    await EmailCode.deleteOne({ _id: row._id }); fail(res, 'هذا البريد مستخدم من قِبل حساب آخر');
  }
  const consumed = await EmailCode.deleteOne({ _id: row._id, digest: wanted });
  if (!consumed.deletedCount) fail(res, 'تم استخدام الرمز بالفعل');
  const oldEmail = req.user.email;
  await User.updateOne({ _id: req.user._id }, { $set: { email: newEmail, emailVerified: true } });
  const emailClient = getEmailClient(req);
  const brand = emailClient === 'web' ? 'Study Birds' : 'COVEY';
  sendContactEmail({ to: oldEmail, subject: `${brand} — إشعار أمني: تغيير البريد الإلكتروني`, text: `تم تغيير البريد الإلكتروني لحسابك إلى ${newEmail}.\nإذا لم تكن أنت من أجرى هذا التغيير، تواصل مع الدعم فوراً.`, client: emailClient, emailContent: { client: emailClient } }).catch(() => {});
  res.json({ email: newEmail, emailVerified: true });
}));
router.get('/sessions', run(async (req, res) => {
  const current = crypto.createHash('sha256').update(req.headers.authorization.slice(7)).digest('hex');
  const rows = await Session.find({ user: req.user._id, revoked: false, expiresAt: { $gt: new Date() } }).sort({ lastSeen: -1 }).lean();
  res.json(rows.map(row => ({ _id: row._id, device: row.device, lastSeen: row.lastSeen, current: row.digest === current })));
}));
router.delete('/sessions/:id', run(async (req, res) => {
  const mongoose = require('mongoose');
  if (!mongoose.isValidObjectId(req.params.id)) fail(res, 'Invalid session');
  const row = await Session.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { $set: { revoked: true } });
  if (!row) fail(res, 'الجلسة غير موجودة', 404); res.json({ revoked: true });
}));
router.post('/sessions/revoke-all', run(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 }, $unset: { refreshTokenHash: 1, refreshTokenExpiry: 1 } });
  await Session.updateMany({ user: req.user._id, revoked: false }, { $set: { revoked: true } });
  res.json({ revoked: true });
}));
module.exports = router;
