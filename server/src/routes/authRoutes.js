const express = require("express");
const {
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
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();
const { rateLimit } = require('express-rate-limit');
const authAttempts = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { message: 'محاولات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا.' } });
router.use(['/register', '/register-web', '/register-web/cancel', '/login', '/google', '/google-web', '/otp/request', '/otp/verify', '/email-otp/request', '/email-otp/verify', '/change-password', '/account'], authAttempts);

const websiteRegistration = (req, res, next) => { req.registrationEmailRequired = true; next(); };
// Keep cached website clients compatible while native mobile calls retain
// their existing endpoint and behavior.
const legacyBrowserRegistration = (req, res, next) => {
  if (require('../utils/mailer').getEmailClient(req) === 'web') req.registrationEmailRequired = true;
  next();
};
router.post("/register", legacyBrowserRegistration, register);
router.post('/register-web', websiteRegistration, register);
router.post('/register-web/cancel', require('../utils/asyncHandler')(require('../utils/webRegistration').cancelWebRegistration));
router.post("/login", login);
router.post("/google", legacyBrowserRegistration, googleLogin);
router.post('/google-web', websiteRegistration, googleLogin);
// #6: Phone OTP login
router.post("/otp/request", requestOtp);
router.post("/otp/verify", verifyOtp);
router.post("/email-otp/request", requestEmailOtp);
router.post("/email-otp/verify", verifyEmailOtp);
router.get("/me", protect, me);
router.patch('/me/profile', protect, require('../controllers/accountProfileController').updateName);
router.post('/avatar', protect, require('../middleware/uploadMiddleware').single('file'), require('../controllers/accountProfileController').uploadAvatar);
router.post("/change-password", protect, changePassword);
router.post("/refresh", refresh);
router.post("/logout", (req, res, next) => {
  // Refresh-only revocations remain supported for offline mobile logout.
  if (req.headers.authorization) return protect(req, res, next);
  next();
}, logout);
router.delete("/account", protect, deleteAccount);
router.post('/account/verification', protect, verifyAccountDeletion);
router.post('/account-deletion/request', authAttempts, requestWebDeletion);
router.post('/account-deletion/confirm', authAttempts, confirmWebDeletion);

module.exports = router;
