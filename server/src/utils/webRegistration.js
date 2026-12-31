const { randomBytes, randomInt, createHmac, timingSafeEqual } = require('node:crypto');
const Pending = require('../models/PendingWebRegistration');
const mailer = require('./mailer');
const hash = value => createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');
const fail = (res, message, status = 400) => { res.status(status); throw new Error(message); };
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function verifyWebRegistration(req, res, identity) {
  await Pending.init();
  const { registrationId, registrationCode } = req.body;
  const fingerprint = hash(JSON.stringify(identity));
  if (registrationCode != null) {
    if (typeof registrationId !== 'string' || typeof registrationCode !== 'string' || !/^\d{6}$/.test(registrationCode)) fail(res, 'أدخل رمز التأكيد المكوّن من 6 أرقام.');
    const row = await Pending.findOneAndUpdate({ email: identity.email, registrationId, fingerprint,
      attempts: { $lt: 5 }, expiresAt: { $gt: new Date() } }, { $inc: { attempts: 1 } }, { new: true });
    const wanted = hash(`${registrationId}:${identity.email}:${registrationCode}`);
    if (!row || !equal(row.digest, wanted)) fail(res, 'رمز غير صحيح أو منتهي الصلاحية.');
    const consumed = await Pending.deleteOne({ _id: row._id, registrationId, fingerprint, digest: wanted });
    if (!consumed.deletedCount) fail(res, 'تم استخدام الرمز بالفعل.');
    return true;
  }
  if (!mailer.isMailerConfigured('web')) fail(res, 'تأكيد البريد غير متاح حاليًا. حاول لاحقًا.', 503);
  const now = new Date();
  const id = randomBytes(24).toString('hex');
  const code = randomInt(100000, 1000000).toString();
  let row;
  try {
    // Unique email + conditional upsert also enforces cooldown across concurrent requests.
    row = await Pending.findOneAndUpdate({ email: identity.email, sentAt: { $lte: new Date(now - 60000) } },
      { $set: { registrationId: id, fingerprint, digest: hash(`${id}:${identity.email}:${code}`),
        attempts: 0, sentAt: now, expiresAt: new Date(+now + 600000) } }, { upsert: true, new: true });
  } catch (error) {
    if (error.code === 11000) fail(res, 'انتظر دقيقة قبل طلب رمز جديد.', 429);
    throw error;
  }
  try {
    await mailer.sendContactEmail({ to: identity.email, client: 'web', subject: 'Study Birds — تأكيد إنشاء الحساب',
      text: `رمز تأكيد إنشاء الحساب: ${code}\nصالح لمدة 10 دقائق. لن يتم إنشاء حسابك قبل تأكيد الرمز.`,
      emailContent: { client: 'web', title: 'تأكيد إنشاء الحساب', code, recipientName: identity.name,
        bodyText: 'أدخل الرمز لإتمام إنشاء حسابك. بدون التأكيد لن يتم إنشاء حساب. صالح لمدة 10 دقائق.' } });
  } catch (error) {
    await Pending.deleteOne({ _id: row._id, registrationId: id });
    throw error;
  }
  res.status(428).json({ requiresRegistrationVerification: true, requiresEmailVerification: true,
    registrationId: id, email: identity.email, expiresIn: 600, retryAfter: 60,
    message: 'أدخل رمز التأكيد لإتمام إنشاء حسابك. لم يتم إنشاء حساب بعد.' });
  return false;
}

async function cancelWebRegistration(req, res) {
  if (typeof req.body.registrationId === 'string') await Pending.deleteOne({ registrationId: req.body.registrationId });
  res.json({ message: 'تم إلغاء طلب التسجيل.' });
}
module.exports = { verifyWebRegistration, cancelWebRegistration };
