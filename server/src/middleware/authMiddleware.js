const jwt = require("jsonwebtoken");
const crypto = require('node:crypto');
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const {authenticateCrmService} = require("../utils/crmServiceAuth");
const {needsRegistrationVerification,canUseRegistrationSession} = require('../utils/registrationPolicy');

const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    res.status(401);
    throw new Error("Not authorized");
  }

  const token = header.split(" ")[1];
  try {
    const serviceUser = await authenticateCrmService(req, token, process.env,
      id => User.findById(id).select("-password"));
    if (serviceUser) { req.user = serviceUser; return next(); }
  } catch (error) {
    res.status(error.status || 401);
    throw error;
  }
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (!["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name)) throw error;
    res.status(401);
    throw new Error("Your session has expired. Please sign in again.");
  }
  const user = await User.findById(decoded.userId).select("-password");

  if (!user) {
    res.status(401);
    throw new Error("User no longer exists");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account is inactive");
  }

  if ((decoded.tokenVersion || 0) !== (user.tokenVersion || 0)) {
    res.status(401); throw new Error('Password changed. Please sign in again.');
  }
  const { Session } = require('../models/MobileWorkspace');
  const digest = crypto.createHash('sha256').update(token).digest('hex');
  if (await Session.exists({ digest, revoked: true })) {
    res.status(401); throw new Error('Session revoked. Please sign in again.');
  }
  if (needsRegistrationVerification(user) && !canUseRegistrationSession(req)) {
    return res.status(403).json({code:'REGISTRATION_EMAIL_REQUIRED',registrationPending:true,message:'أكمل تأكيد بريدك لإتمام إنشاء الحساب.'});
  }
  // Track mobile devices, but enforce revocation even when the header is omitted.
  if (['mobile', 'web'].includes(req.headers['x-study-birds-client'])) {
    const session = await Session.findOneAndUpdate({ digest }, {
      $set: { lastSeen: new Date() },
      $setOnInsert: { user: user._id, expiresAt: new Date(decoded.exp * 1000), device: String(req.headers['user-agent'] || 'COVEY Mobile').slice(0, 200) },
    }, { upsert: true, new: true });
    if (session.revoked) { res.status(401); throw new Error('Session revoked. Please sign in again.'); }
  }

  req.user = user;
  req.googlePasswordVerifiedAt = decoded.googlePasswordVerifiedAt;
  next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    res.status(403);
    throw new Error("Forbidden");
  }

  next();
};

module.exports = {
  protect,
  authorize,
};
