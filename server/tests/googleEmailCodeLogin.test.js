const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const mongoose = require('mongoose');
const express = require('express');
const { OAuth2Client } = require('google-auth-library');
const { MongoMemoryServer } = require(path.join(
  process.env.STUDY_BIRDS_TEST_TOOLS,
  'node_modules/mongodb-memory-server-core',
));

test('Google email-code confirmation completes login with strict session schema', async () => {
  const mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  let server;
  const mailer = require('../src/utils/mailer');
  const original = {
    configured: mailer.isMailerConfigured,
    send: mailer.sendContactEmail,
    verify: OAuth2Client.prototype.verifyIdToken,
    jwtSecret: process.env.JWT_SECRET,
    googleClientId: process.env.GOOGLE_CLIENT_ID,
  };
  const codes = new Map();
  process.env.JWT_SECRET = 'isolated-google-email-code-test-secret';
  process.env.GOOGLE_CLIENT_ID = 'google-email-code-test';
  mailer.isMailerConfigured = () => true;
  mailer.sendContactEmail = async (message) => {
    codes.set(message.to, message.emailContent.code);
  };
  OAuth2Client.prototype.verifyIdToken = async () => ({
    getPayload: () => ({
      sub: 'strict-google-email-code-user',
      email: 'strict-google@example.test',
      email_verified: true,
      name: 'Strict Google User',
    }),
  });

  try {
    await mongoose.connect(mongo.getUri());
    const User = require('../src/models/User');
    const { EmailCode, Session } = require('../src/models/MobileWorkspace');
    Session.schema.set('strict', 'throw');
    await Promise.all([User.init(), EmailCode.init(), Session.init()]);

    const app = express();
    app.use(express.json());
    app.use('/api/auth', require('../src/routes/authRoutes'));
    app.use(require('../src/middleware/errorMiddleware').errorHandler);
    server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });

    async function login(body) {
      const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/auth/google`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      return { status: response.status, data: await response.json() };
    }

    const pending = await login({ credential: 'mock-google-proof' });
    assert.equal(pending.status, 428);
    const code = codes.get('strict-google@example.test');
    assert.match(code, /^\d{6}$/);

    const confirmed = await login({ credential: 'mock-google-proof', emailCode: code });
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.data));
    assert.ok(confirmed.data.token);
    assert.ok(confirmed.data.refreshToken);

    const user = await User.findOne({ email: 'strict-google@example.test' });
    const session = await Session.findOne({ user: user._id });
    assert.ok(session);
    assert.ok(session.deviceId);
    assert.ok(session.refreshHash);
    assert.ok(session.refreshExpiresAt);
    assert.equal(session.digest.length, 64);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    mailer.isMailerConfigured = original.configured;
    mailer.sendContactEmail = original.send;
    OAuth2Client.prototype.verifyIdToken = original.verify;
    if (original.jwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = original.jwtSecret;
    if (original.googleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = original.googleClientId;
    await mongoose.disconnect();
    await mongo.stop();
  }
});
