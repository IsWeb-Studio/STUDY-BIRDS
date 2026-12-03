const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('verification code keeps the requested web channel and Study Birds subject', async () => {
  const sent = [];
  const row = { _id: 'code-row' };
  const EmailCode = {
    findOne: async () => null,
    findOneAndUpdate: async () => row,
    deleteOne: async () => ({ deletedCount: 1 }),
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src/utils/mobileEmailCodes.js'), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    process: { env: { JWT_SECRET: 'test-secret' } },
    Date, String, Error,
    require: (name) => name === 'node:crypto' ? crypto :
      name === '../models/MobileWorkspace' ? { EmailCode } :
      name === './mailer' ? { isMailerConfigured: () => true,
        sendContactEmail: async (message) => sent.push(message) } : require(name),
  });
  await module.exports.sendCode({ _id: 'user-1', email: 'student@example.test', name: 'Ada Lovelace' },
    'login', { status() {} }, 'web');
  assert.equal(sent[0].client, 'web');
  assert.equal(sent[0].emailContent.client, 'web');
  assert.match(sent[0].subject, /^Study Birds/);
});

test('a recent web code does not suppress an app email code request', async () => {
  const sent = [];
  const row = { _id: 'code-row', client: 'web', updatedAt: new Date() };
  const updates = [];
  const EmailCode = {
    findOne: async () => row,
    findOneAndUpdate: async (_query, update) => {
      updates.push(update.$set);
      row.client = update.$set.client;
      return row;
    },
    deleteOne: async () => ({ deletedCount: 1 }),
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src/utils/mobileEmailCodes.js'), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    process: { env: { JWT_SECRET: 'test-secret' } },
    Date, String, Error,
    require: (name) => name === 'node:crypto' ? crypto :
      name === '../models/MobileWorkspace' ? { EmailCode } :
      name === './mailer' ? { isMailerConfigured: () => true,
        sendContactEmail: async (message) => sent.push(message) } : require(name),
  });
  await module.exports.sendCode({ _id: 'user-1', email: 'student@example.test', name: 'Ada Lovelace' },
    'verify', { status() {} }, 'mobile');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].client, 'mobile');
  assert.equal(updates[0].client, 'mobile');
});

test('same-channel resend cooldown is reported instead of silently succeeding', async () => {
  const row = { _id: 'code-row', client: 'mobile', updatedAt: new Date() };
  const EmailCode = { findOne: async () => row };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src/utils/mobileEmailCodes.js'), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    process: { env: { JWT_SECRET: 'test-secret' } },
    Date, String, Error,
    require: (name) => name === 'node:crypto' ? crypto :
      name === '../models/MobileWorkspace' ? { EmailCode } :
      name === './mailer' ? { isMailerConfigured: () => true,
        sendContactEmail: async () => { throw new Error('must not send during cooldown'); } } : require(name),
  });
  let status;
  await assert.rejects(module.exports.sendCode({ _id: 'user-1' }, 'verify', {
    status(value) { status = value; },
  }, 'mobile'));
  assert.equal(status, 429);
});
