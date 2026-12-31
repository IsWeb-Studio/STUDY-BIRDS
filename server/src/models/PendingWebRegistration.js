const mongoose = require('mongoose');

// A short-lived mailbox challenge, NOT a User or a login credential.
// Passwords are never persisted here, even as reusable password hashes.
const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  registrationId: { type: String, required: true, unique: true },
  fingerprint: { type: String, required: true },
  digest: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
module.exports = mongoose.model('PendingWebRegistration', schema);
