// Only public registrations created after this policy opt into the gate.
// An old account with emailVerified=false must keep its existing login behavior.
const needsRegistrationVerification = user => user?.registrationPending === true && user.emailVerified !== true;
const permitted = new Set([
  'GET /api/auth/me',
  'POST /api/auth/logout',
  'POST /api/mobile-security/email/request',
  'POST /api/mobile-security/email/confirm',
]);
const canUseRegistrationSession = req => permitted.has(`${req.method} ${(req.originalUrl || '').split('?')[0].replace(/\/+$/, '')}`);
module.exports = {needsRegistrationVerification, canUseRegistrationSession};
