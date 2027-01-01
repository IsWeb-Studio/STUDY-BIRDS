const { sendCode, consume } = require('../utils/mobileEmailCodes');
const { getEmailClient } = require('../utils/mailer');
const { needsRegistrationVerification } = require('../utils/registrationPolicy');
const { passwordError } = require('../utils/passwordPolicy');
const { randomBytes, createHash, randomUUID } = require('node:crypto');
const User = require("../models/User");
const StudentProfile = require("../models/StudentProfile");
const { OAuth2Client } = require("google-auth-library");
const asyncHandler = require("../utils/asyncHandler");
const generateToken = require("../utils/generateToken");
const { recordReferralSignup } = require("../utils/studentWallet");
const { Challenge } = require('../models/IdentityCredential');
const sms = require('../utils/cashMisrSms');

const googleClient = new OAuth2Client();

const serializeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  authProvider: user.authProvider,
  emailVerified: user.emailVerified,
  registrationPending: needsRegistrationVerification(user),
  verifiedPhone: user.verifiedPhone || null,
  hasPassword: Boolean(user.password),
  employeeRole: user.employeeRole || null,
  crmLinked: Boolean(user.crmIdentity?.companyId),
  permissions: user.permissions || [],
  linkedUniversity: user.linkedUniversity || null,
});


const ensureStudentProfile = async (userId) => {
  const existingProfile = await StudentProfile.findOne({ user: userId });
  if (!existingProfile) {
    await StudentProfile.create({ user: userId });
  }
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (typeof name !== 'string' || name.trim().length > 120 || typeof email !== 'string' ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    res.status(400);
    throw new Error('أدخل اسمًا وبريدًا صحيحين وكلمة مرور من 8 أحرف على الأقل. إذا كانت كلمة المرور طويلة جدًا، استخدم واحدة أقصر.');
  }
  const normalizedEmail = String(email || "").toLowerCase().trim();

  if (!String(name || "").trim() || !normalizedEmail || !password) {
    res.status(400);
    throw new Error("Name, email, and password are required");
  }

  // Agents (partner) can self-register; universities and employees must be admin-created.
  const weakPassword = passwordError(password);
  if (weakPassword) { res.status(400); throw new Error(weakPassword); }
  const allowedSelfRegisterRoles = ["student", "parent", "partner"];
  const requestedRole = req.body.role;
  const role = allowedSelfRegisterRoles.includes(requestedRole) ? requestedRole : "student";

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    res.status(400);
    throw new Error("Email already in use");
  }

  if (req.registrationEmailRequired && !require('../utils/mailer').isMailerConfigured(getEmailClient(req))) {
    res.status(503);
    throw new Error('تأكيد البريد غير متاح حاليًا. حاول إنشاء الحساب لاحقًا.');
  }

  if (req.registrationEmailRequired) {
    const confirmed = await require('../utils/webRegistration').verifyWebRegistration(req, res, {
      provider: 'local', name: name.trim(), email: normalizedEmail, password, role,
      referralCode: typeof req.body.referralCode === 'string' ? req.body.referralCode.trim() : '',
    });
    if (!confirmed) return;
  }

  const user = await User.create({
    name: String(name || "").trim(),
    email: normalizedEmail,
    password,
    role,
    authProvider: "local",
    registrationPending: false,
    emailVerified: req.registrationEmailRequired === true,
  });

  if (role === "student") await ensureStudentProfile(user._id);
  if (typeof req.body.referralCode === "string" && req.body.referralCode.trim()) {
    await recordReferralSignup(user._id, req.body.referralCode).catch((error) => console.error("Referral signup failed", error.message));
  }

  const tokens = await issueTokenPair(user, {}, req);
  res.status(201).json({ ...tokens, user: serializeUser(user) });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 200) {
    res.status(400); throw new Error('Email and password are required');
  }
  const normalizedEmail = String(email || "").toLowerCase().trim();

  if (!normalizedEmail || !password) {
    res.status(400);
    throw new Error("Email and password are required");
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !(await user.comparePassword(password))) {
    res.status(401);
    throw new Error("Invalid credentials");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated by an administrator");
  }

  if (user.twoFactorEnabled) {
    if (!req.body.twoFactorCode) {
      await sendCode(user, 'login', res, getEmailClient(req));
      return res.status(428).json({ message: 'أدخل رمز التحقق المرسل إلى بريدك.', requiresTwoFactor: true });
    }
    await consume(user, 'login', req.body.twoFactorCode, res);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueTokenPair(user, {}, req);
  res.json({ ...tokens, user: serializeUser(user) });
});

const googleLogin = asyncHandler(async (req, res) => {
  const { credential } = req.body;
  // Accept the original mobile challenge field during rolling app updates.
  const emailCode = req.body.emailCode ?? req.body.twoFactorCode;
  const googleClientIds = String(process.env.GOOGLE_CLIENT_ID || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!googleClientIds.length) {
    res.status(503);
    throw new Error("Google sign-in is not configured");
  }

  if (!credential) {
    res.status(400);
    throw new Error("Google credential is required");
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: googleClientIds,
  });

  const payload = ticket.getPayload();

  if (!payload?.sub || !payload.email || !payload.email_verified) {
    res.status(401);
    throw new Error("Unable to verify Google account");
  }

  const normalizedEmail = payload.email.toLowerCase().trim();
  // Resolve by googleId first. Matching on email alone would adopt whatever
  // account happens to hold the address, which is the pre-hijacking hole: anyone
  // could register victim@gmail.com with a password of their choosing and wait
  // for the real owner to arrive via Google. Email is only considered below,
  // under explicit rules. See SERVER_AUDIT_REPORT.md (C-2).
  let user = await User.findOne({ googleId: payload.sub });
  let createdNow = false;

  if (!user) {
    const claimed = await User.findOne({ email: normalizedEmail });

    if (!claimed) {
      if (req.registrationEmailRequired) {
        if (emailCode != null) req.body.registrationCode = emailCode;
        const confirmed = await require('../utils/webRegistration').verifyWebRegistration(req, res, {
          provider: 'google', email: normalizedEmail, googleId: payload.sub,
          name: payload.name || normalizedEmail.split('@')[0],
        });
        if (!confirmed) return;
      }
      createdNow = true;
      user = await User.create({
        name: payload.name || normalizedEmail.split("@")[0],
        email: normalizedEmail,
        googleId: payload.sub,
        authProvider: "google",
        // Google only returns this payload after we require email_verified=true.
        // Browser registration still has its explicit web challenge above; for
        // mobile, asking Google to prove the same mailbox again by email OTP
        // can leave sign-in waiting forever on a mail provider.
        emailVerified: true,
        registrationPending: false,
        avatar: payload.picture,
        role: "student",
      });

      await ensureStudentProfile(user._id);
    } else if (!claimed.isActive) {
      res.status(403);
      throw new Error("This account has been deactivated by an administrator");
    } else if (claimed.emailVerified) {
      // The account already proved it owns this address, and Google just proved
      // the same. Linking is safe: both sides attest to the same mailbox.
      user = claimed;
      user.googleId = user.googleId || payload.sub;
    } else if (["admin", "employee"].includes(claimed.role)) {
      // Never let a mailbox alone take over a privileged account — a staff
      // account must be linked deliberately by an administrator.
      res.status(409);
      throw new Error("هذا البريد مرتبط بحساب موظف. تواصل مع الإدارة لربط الحساب بـ Google.");
    } else {
      // Takeover: Google verified this mailbox, the existing account never did.
      // The real owner of the address gets the account, and any credential the
      // squatter planted is destroyed — password cleared, refresh token dropped,
      // every outstanding session invalidated via tokenVersion.
      user = await User.findOneAndUpdate(
        { _id: claimed._id, emailVerified: { $ne: true } },
        {
          $set: { googleId: payload.sub, emailVerified: true, authProvider: "google", passwordChangedAt: new Date() },
          $unset: { password: 1, refreshTokenHash: 1, refreshTokenExpiry: 1 },
          $inc: { tokenVersion: 1 },
        },
        { new: true },
      );

      if (!user) {
        // The account verified itself between our read and this write.
        res.status(409);
        throw new Error("تم تأكيد هذا البريد للتو. سجّل الدخول بكلمة المرور ثم اربط Google من الإعدادات.");
      }

      const { Session } = require("../models/MobileWorkspace");
      await Session.updateMany({ user: user._id, revoked: false }, { $set: { revoked: true } });
    }
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated by an administrator");
  }

  if (!user.avatar && payload.picture) {
    user.avatar = payload.picture;
  }

  if (!user.authProvider) {
    user.authProvider = user.password ? "local" : "google";
  }

  // The dedicated browser entry point retains its unfinished signup challenge.
  // The mobile endpoint keeps its original behavior unchanged.
  if (!createdNow && !user.emailVerified && (!req.registrationEmailRequired || !user.registrationPending)) {
    user.emailVerified = true;
  }

  // Persist Google linkage before any challenge check.
  await user.save();

  if (!user.emailVerified) {
    // NEW user: one-time email verification before they can set a password.
    if (!emailCode) {
      await sendCode(user, 'login', res, getEmailClient(req));
      return res.status(428).json({
        message: 'أدخل رمز التأكيد المرسل إلى بريد حسابك في Google.',
        requiresEmailVerification: true,
      });
    }
    await consume(user, 'login', emailCode, res);
    user.emailVerified = true;
    user.registrationPending = false;
  } else if (user.twoFactorEnabled) {
    // RETURNING user with 2FA: require code on every login.
    if (!emailCode) {
      await sendCode(user, 'login', res, getEmailClient(req));
      return res.status(428).json({
        message: 'أدخل رمز التحقق المرسل إلى بريدك.',
        requiresTwoFactor: true,
      });
    }
    await consume(user, 'login', emailCode, res);
  }
  user.lastLoginAt = new Date();
  await user.save();

  if (user.role === "student") {
    await ensureStudentProfile(user._id);
  }

  const tokens = await issueTokenPair(user, { googlePasswordVerifiedAt: Date.now() }, req);
  res.json({ ...tokens, user: serializeUser(user) });
});

const me = asyncHandler(async (req, res) => {
  const account = await User.findById(req.user._id).select("password");
  const profile =
    req.user.role === "student" || req.user.role === "partner"
      ? await StudentProfile.findOne({ user: req.user._id })
      : null;

  // NEW — additive extra context for the two new roles. Neither branch
  // touches the student/partner path above.
  let parentLinkedChildrenCount = null;
  let university = null;

  if (req.user.role === "parent") {
    const ParentLink = require("../models/ParentLink");
    parentLinkedChildrenCount = await ParentLink.countDocuments({
      parent: req.user._id,
      status: "approved",
    });
  }

  if (req.user.role === "university" && req.user.linkedUniversity) {
    const University = require("../models/University");
    university = await University.findById(req.user.linkedUniversity).lean();
  }

  res.json({
    user: { ...req.user.toObject(), registrationPending: needsRegistrationVerification(req.user), hasPassword: Boolean(account?.password) },
    profile,
    parentLinkedChildrenCount,
    university,
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!newPassword) {
    res.status(400);
    throw new Error("New password is required");
  }

  if (typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400);
    throw new Error("New password must be at least 8 characters");
  }
  if (Buffer.byteLength(newPassword, 'utf8') > 72) {
    res.status(400); throw new Error('كلمة المرور طويلة جدًا. استخدم كلمة مرور أقصر.');
  }
  if (currentPassword != null && (typeof currentPassword !== 'string' || currentPassword.length > 200)) {
    res.status(400); throw new Error('راجع كلمة المرور الحالية وحاول مجددًا.');
  }

  const weakPassword = passwordError(newPassword);
  if (weakPassword) { res.status(400); throw new Error(weakPassword); }

  const user = await User.findById(req.user._id);

  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  const verifiedAt = req.googlePasswordVerifiedAt;
  const googleVerified = typeof verifiedAt === 'number' &&
    verifiedAt <= Date.now() && Date.now() - verifiedAt < 10 * 60 * 1000;
  if (req.body.passwordSetup === true && !googleVerified) {
    res.status(400);
    throw new Error('انتهى تأكيد حساب Google أو لم يصل إلى السيرفر. أعد الدخول بجوجل وأكد الكود، ثم احفظ كلمة المرور.');
  }
  if (user.password && !currentPassword && !googleVerified) {
    res.status(400);
    throw new Error("Current password is required");
  }

  if (user.password && !googleVerified && !(await user.comparePassword(currentPassword))) {
    res.status(400);
    throw new Error("Current password is incorrect");
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  // Atomic increment: concurrent password changes must never reuse a version.
  user.$inc('tokenVersion', 1);
  user.refreshTokenHash = undefined;
  user.refreshTokenExpiry = undefined;
  await user.save();

  // A password change must end every device, not just this one. The tokenVersion
  // bump above kills outstanding access tokens; refresh tokens now live on
  // session rows, so they have to be revoked explicitly or another device could
  // rotate itself a fresh token with the new version.
  const { Session } = require('../models/MobileWorkspace');
  await Session.updateMany({ user: user._id, revoked: false },
    { $set: { revoked: true, revokedAt: new Date() }, $unset: { refreshHash: 1, refreshExpiresAt: 1 } });

  // Replace this client's credentials; every previously issued JWT is invalid.
  const tokens = await issueTokenPair(user, {}, req);
  res.json({ message: "Password updated successfully", ...tokens, user: serializeUser(user) });
});

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
// A refresh token replayed within this window of its rotation is treated as a
// client race (refused, not revoked); beyond it, as a leak (lineage revoked).
const REFRESH_RACE_GRACE_MS = 30 * 1000;

function makeRefreshToken() {
  return randomBytes(32).toString('hex');
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

const DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]{8,100}$/;

const accessDigest = (token) => createHash('sha256').update(token).digest('hex');
const deviceLabel = (req) => String(req?.headers?.['user-agent'] || 'COVEY client').slice(0, 200);

// Clients may pin a stable device so re-login replaces that device's session
// instead of accumulating rows. The mobile app does not send one yet, so a
// per-login UUID is the fallback.
function requestedDeviceId(req) {
  const raw = req?.headers?.['x-study-birds-device'] ?? req?.body?.deviceId;
  return typeof raw === 'string' && DEVICE_ID_PATTERN.test(raw) ? raw : null;
}

// Writes the per-device credential. The refresh token lives on the session, never
// on User, so revoking one device cannot be undone by calling /auth/refresh.
async function recordSession(user, token, refresh, req, deviceId = null) {
  const { Session } = require('../models/MobileWorkspace');
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await Session.findOneAndUpdate(
    { user: user._id, deviceId: deviceId || requestedDeviceId(req) || randomUUID() },
    {
      $set: {
        digest: accessDigest(token),
        refreshHash: hashToken(refresh),
        refreshExpiresAt: expiresAt,
        device: deviceLabel(req),
        lastSeen: new Date(),
        revoked: false,
        expiresAt,
      },
      $unset: { revokedAt: 1 },
      $setOnInsert: { usedRefreshHashes: [] },
    },
    { upsert: true, new: true },
  );
}

async function issueTokenPair(user, claims = {}, req = null) {
  const refresh = makeRefreshToken();
  // Do not resurrect credentials after concurrent logout/password revocation.
  const version = user.tokenVersion || 0;
  const account = await User.findOneAndUpdate({
    _id: user._id, isActive: true,
    $or: [{ tokenVersion: version }, ...(version === 0 ? [{ tokenVersion: { $exists: false } }] : [])],
  }, {
    // Drain the single-slot legacy credential; sessions own refresh now.
    $unset: { refreshTokenHash: 1, refreshTokenExpiry: 1 },
  }, { new: true });
  if (!account) {
    const error = new Error('Session changed. Please sign in again.');
    error.statusCode = 401;
    throw error;
  }
  const token = generateToken(account._id, account.tokenVersion, claims);
  await recordSession(account, token, refresh, req);
  return { token, refreshToken: refresh };
}

const refresh = asyncHandler(async (req, res) => {
  const raw = req.body.refreshToken;
  if (typeof raw !== 'string' || !/^[a-f0-9]{64}$/.test(raw.trim())) {
    res.status(400);
    throw new Error('Invalid refresh token');
  }
  const { Session } = require('../models/MobileWorkspace');
  const presented = hashToken(raw.trim());
  const now = new Date();

  // Reuse detection: this token was already rotated away. Two very different
  // things look identical here — a client that fired two refreshes at once and
  // lost the race, and an attacker replaying a token they stole. Both are refused,
  // but only the second revokes, and only the lineage it belongs to (that one
  // device's chain). Revoking the whole account would let a single stale token
  // sign the user out everywhere on demand; revoking on a race would make the
  // app log itself out whenever two requests overlap.
  const lineage = await Session.findOne({ usedRefreshHashes: presented })
    .select('_id revoked lastRotatedAt').lean();
  if (lineage) {
    const raced = lineage.lastRotatedAt && now - new Date(lineage.lastRotatedAt) < REFRESH_RACE_GRACE_MS;
    if (!lineage.revoked && !raced) {
      await Session.updateOne({ _id: lineage._id },
        { $set: { revoked: true, revokedAt: now }, $unset: { refreshHash: 1, refreshExpiresAt: 1 } });
    }
    res.status(401);
    throw new Error('Invalid or expired refresh token');
  }

  const nextRefresh = makeRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  // Compare-and-swap consumes the old token exactly once, even concurrently, and
  // `revoked: false` is what makes per-device sign-out stick.
  const session = await Session.findOneAndUpdate({
    refreshHash: presented, refreshExpiresAt: { $gt: now }, revoked: false,
  }, {
    $set: { refreshHash: hashToken(nextRefresh), refreshExpiresAt: expiresAt, expiresAt, lastSeen: now, lastRotatedAt: now },
    $push: { usedRefreshHashes: { $each: [presented], $slice: -10 } },
  }, { new: true });

  let user;
  if (session) {
    user = await User.findOne({ _id: session.user, isActive: true });
  } else {
    // Backward compatibility: a refresh token issued before per-device sessions
    // existed still works once, and is migrated onto a session row below.
    user = await User.findOneAndUpdate({
      refreshTokenHash: presented,
      refreshTokenExpiry: { $gt: now },
      isActive: true,
    }, { $unset: { refreshTokenHash: 1, refreshTokenExpiry: 1 } }, { new: true });
  }
  if (!user) {
    res.status(401);
    throw new Error('Invalid or expired refresh token');
  }

  const token = generateToken(user._id, user.tokenVersion);
  if (session) {
    await Session.updateOne({ _id: session._id }, { $set: { digest: accessDigest(token) } });
  } else {
    await recordSession(user, token, nextRefresh, req);
  }

  res.json({ token, refreshToken: nextRefresh, user: serializeUser(user) });
});

const logout = asyncHandler(async (req, res) => {
  const { Session } = require('../models/MobileWorkspace');
  const raw = req.body.refreshToken;
  const hasRefresh = typeof raw === 'string' && /^[a-f0-9]{64}$/.test(raw.trim());
  const presented = hasRefresh ? hashToken(raw.trim()) : null;
  const now = new Date();
  // Revoking the presenting device only. Signing out of the website used to bump
  // tokenVersion and 401 the phone app too; a global sign-out is now opt-in.
  const endDevice = { $set: { revoked: true, revokedAt: now }, $unset: { refreshHash: 1, refreshExpiresAt: 1 } };

  if (req.user) {
    if (req.body.allDevices === true) {
      await User.updateOne({ _id: req.user._id }, {
        $inc: { tokenVersion: 1 },
        $unset: { refreshTokenHash: 1, refreshTokenExpiry: 1 },
      });
      await Session.updateMany({ user: req.user._id, revoked: false }, endDevice);
      return res.json({ ok: true, allDevices: true });
    }

    const digest = accessDigest(String(req.headers.authorization || '').slice(7));
    const ended = await Session.findOneAndUpdate(
      { user: req.user._id, revoked: false, ...(presented ? { refreshHash: presented } : { digest }) },
      endDevice,
    );
    if (!ended) {
      // A token minted before sessions existed, or a browser token re-signed by
      // webSession: record the revocation so protect rejects it from now on.
      await Session.updateOne({ digest }, {
        $set: { user: req.user._id, revoked: true, revokedAt: now, device: deviceLabel(req),
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
      }, { upsert: true });
      await User.updateOne({ _id: req.user._id }, { $unset: { refreshTokenHash: 1, refreshTokenExpiry: 1 } });
    }
    return res.json({ ok: true });
  }

  // Offline mobile revocation carrying only a refresh token.
  if (!hasRefresh) {
    res.status(401);
    throw new Error('A valid session is required');
  }
  // Idempotent: a device that is already signed out, or whose token was rotated
  // away, is not an error — there is simply nothing left to end.
  if (await Session.findOneAndUpdate(
    { $or: [{ refreshHash: presented }, { usedRefreshHashes: presented }] }, endDevice,
  )) {
    return res.json({ ok: true });
  }
  const legacy = await User.updateOne(
    { refreshTokenHash: presented, refreshTokenExpiry: { $gt: now } },
    { $unset: { refreshTokenHash: 1, refreshTokenExpiry: 1 } },
  );
  if (!legacy.matchedCount) {
    res.status(401);
    throw new Error('Invalid or expired session');
  }
  res.json({ ok: true });
});

// Phone OTP login — step 1: send code via SMS (CashMisr)
const requestOtp = asyncHandler(async (req, res) => {
  if (!sms.ready()) return res.status(503).json({ message: 'Phone login is not configured' });
  const phone = String(req.body.phone || '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return res.status(400).json({ message: 'أدخل رقمًا دوليًا يبدأ بـ + ورمز الدولة' });
  const account = await User.findOne({ verifiedPhone: phone });
  if (account?.twoFactorEnabled) return res.status(403).json({
    message: 'Use your password or identity provider and complete two-factor verification.',
    requiresTwoFactor: true,
  });
  const key = `otp-login:${phone}`;
  const existing = await Challenge.findOne({ key, purpose: 'otp-login', expiresAt: { $gt: new Date(Date.now() + 9 * 60 * 1000) } });
  if (existing) return res.status(429).json({ message: 'انتظر دقيقة قبل طلب رمز جديد' });
  await Challenge.deleteOne({ key });
  const code = sms.generate();
  try {
    await sms.send(phone, code);
  } catch (e) {
    return res.status(502).json({ message: e.message || 'تعذر إرسال الرمز. حاول مجدداً.' });
  }
  await Challenge.create({ key, purpose: 'otp-login', value: sms.hash(phone, code), expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
  res.json({ sent: true });
});

// Phone OTP login — step 2: verify code + issue JWT
const verifyOtp = asyncHandler(async (req, res) => {
  if (!sms.ready()) return res.status(503).json({ message: 'Phone login is not configured' });
  const phone = String(req.body.phone || '').trim();
  const code  = String(req.body.code  || '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6}$/.test(code)) return res.status(400).json({ message: 'رقم أو رمز غير صالح' });
  const pending = await Challenge.findOneAndDelete({ key: `otp-login:${phone}`, purpose: 'otp-login', expiresAt: { $gt: new Date() } });
  if (!pending || pending.value !== sms.hash(phone, code)) return res.status(401).json({ message: 'رمز التحقق غير صحيح أو منتهي الصلاحية' });
  let user = await User.findOne({ verifiedPhone: phone });
  if (!user) {
    user = await User.create({ name: phone, email: `${phone.replace('+', '')}@phone.studybirds.net`, verifiedPhone: phone, authProvider: 'phone', role: 'student' });
    await ensureStudentProfile(user._id);
  }
  if (!user.isActive) return res.status(403).json({ message: 'الحساب موقوف' });
  if (user.twoFactorEnabled) return res.status(403).json({
    message: 'Use your password or identity provider and complete two-factor verification.',
    requiresTwoFactor: true,
  });
  user.verifiedPhone = phone;
  user.lastLoginAt = new Date();
  await user.save();
  const tokens = await issueTokenPair(user, {}, req);
  res.json({ ...tokens, user: serializeUser(user) });
});

// Email OTP login — step 1: send code via Brevo
const requestEmailOtp = asyncHandler(async (req, res) => {
  const { isMailerConfigured } = require('../utils/mailer');
  const emailClient = getEmailClient(req);
  if (!isMailerConfigured(emailClient)) { res.status(503); throw new Error('إرسال البريد غير مهيأ على السيرفر'); }
  const email = String(req.body.email || '').toLowerCase().trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400); throw new Error('أدخل بريدًا إلكترونيًا صحيحًا');
  }
  const user = await User.findOne({ email, isActive: true });
  if (user?.twoFactorEnabled) return res.status(403).json({
    message: 'Use your password or identity provider and complete two-factor verification.',
    requiresTwoFactor: true,
  });
  if (user) await sendCode(user, 'emaillogin', res, emailClient);
  res.json({ sent: true });
});

// Email OTP login — step 2: verify code + issue JWT
const verifyEmailOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const code  = String(req.body.code  || '').trim();
  if (!email || !/^\d{6}$/.test(code)) {
    res.status(400); throw new Error('بريد إلكتروني أو رمز غير صحيح');
  }
  const user = await User.findOne({ email, isActive: true });
  if (user?.twoFactorEnabled) return res.status(403).json({
    message: 'Use your password or identity provider and complete two-factor verification.',
    requiresTwoFactor: true,
  });
  await consume(user, 'emaillogin', code, res);
  if (user.role === 'student') await ensureStudentProfile(user._id);
  user.emailVerified = true;
  user.lastLoginAt = new Date();
  user.registrationPending = false;
  await user.save();
  const tokens = await issueTokenPair(user, {}, req);
  res.json({ ...tokens, user: serializeUser(user) });
});

const deleteAccount = asyncHandler(async (req, res) => {
  const { password } = req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  // Local-auth users must verify their password; Google/phone users have no password
  if (user.password) {
    if (!password) {
      res.status(400);
      throw new Error('كلمة المرور مطلوبة');
    }
    if (!(await user.comparePassword(password))) {
      res.status(401);
      throw new Error('كلمة المرور غير صحيحة');
    }
  } else {
    await consume(user, 'delete-account', req.body.emailCode, res);
  }

  // Remove associated data
  await require('../utils/accountDeletion').enqueueDeletion(user, getEmailClient(req));
  res.status(202).json({ ok: true, deletionPending: true });
});

const verifyAccountDeletion = asyncHandler(async (req, res) => {
  await sendCode(req.user, 'delete-account', res, getEmailClient(req));
  res.json({ sent: true });
});

// Public web flow also works after uninstalling the mobile app. A generic
// response prevents disclosure of whether an email address has an account.
const requestWebDeletion = asyncHandler(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ message: 'Enter a valid email address' });
  }
  const user = await User.findOne({ email, isActive: true });
  if (user) await sendCode(user, 'delete-account', res, getEmailClient(req));
  res.json({ sent: true });
});

const confirmWebDeletion = asyncHandler(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const user = await User.findOne({ email, isActive: true });
  await consume(user, 'delete-account', req.body.code, res);
  await require('../utils/accountDeletion').enqueueDeletion(user, getEmailClient(req));
  res.status(202).json({ ok: true, deletionPending: true });
});

module.exports = {
  serializeUser,
  serializeUser,
  ensureStudentProfile,
  issueTokenPair,
  register,
  login,
  googleLogin,
  requestOtp,
  verifyOtp,
  requestEmailOtp,
  verifyEmailOtp,
  me,
  changePassword,
  refresh,
  logout,
  deleteAccount,
  verifyAccountDeletion,
  requestWebDeletion,
  confirmWebDeletion,
};
