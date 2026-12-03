const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { renderBrandedEmail } = require('../src/utils/brandedEmail');

test('web origin and explicit headers map to the right mail channel', () => {
  const { getEmailClient } = require('../src/utils/mailer');
  assert.equal(getEmailClient({ headers: { 'x-study-birds-client': 'web' } }), 'web');
  assert.equal(getEmailClient({ headers: { 'x-study-birds-client': 'mobile' } }), 'mobile');
  assert.equal(getEmailClient({ headers: { origin: 'https://studybirds.net' } }), 'web');
  assert.equal(getEmailClient({ headers: { origin: 'https://unknown.example.test' } }), 'mobile');
});

test('web transactional emails use Study Birds artwork while the default app email stays Covey', () => {
  const web = renderBrandedEmail({ client: 'web', subject: 'Login code', text: 'Code: 123456',
    emailContent: { code: '123456' } });
  const app = renderBrandedEmail({ client: 'mobile', subject: 'Login code', text: 'Code: 123456',
    emailContent: { code: '123456' } });
  assert.match(web, /email-assets\/web\/header\.png/);
  assert.match(web, /email-assets\/web\/logo\.png/);
  assert.match(web, /Study Birds/);
  assert.doesNotMatch(web, /COVEY/);
  assert.match(web, /background:#202226/);
  assert.match(web, /<img src="[^"]*email-assets\/web\/logo\.png\?v=20261203" width="210"/);
  assert.match(web, /border-top:1px solid #dce3ed;background:#f5f7fa/);
  assert.doesNotMatch(web, /background:#fff;border-radius:4px/);
  assert.match(app, /email-assets\/header\.png/);
  assert.doesNotMatch(app, /email-assets\/web\//);
  assert.match(app, /COVEY/);
});

test('the deployed web email header and logo are valid PNG assets', () => {
  for (const filename of ['header.png', 'logo.png']) {
    const asset = fs.readFileSync(path.join(__dirname, '../assets/email/web', filename));
    assert.deepEqual([...asset.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    if (filename === 'logo.png') assert.equal(asset[25], 6, 'logo.png must be an RGBA PNG');
    assert.ok(asset.length > 10000);
  }
});

test('mailer selects the channel From address and matching brand for each email', async () => {
  const sent = [];
  const module = { exports: {} };
  const nodemailer = { createTransport: () => ({ sendMail: async (message) => sent.push(message) }) };
  const source = fs.readFileSync(path.join(__dirname, '../src/utils/mailer.js'), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    process: { env: {
      SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'smtp-user', SMTP_PASS: 'smtp-pass',
      SMTP_FROM: 'fallback@example.test',
      APP_EMAIL_FROM: 'coveyglobal@gmail.com',
      WEB_EMAIL_FROM: 'studybirdsegypt@gmail.com',
    } },
    require: (name) => name === 'nodemailer' ? nodemailer : name === 'https' ? { request() { throw new Error('Brevo must not be used in this SMTP test'); } } : require(path.join(__dirname, '../src/utils', name)),
    Map, String, Number, Boolean, Promise,
  });
  await module.exports.sendContactEmail({ to: 'app@example.test', subject: 'App', text: 'Code', client: 'mobile' });
  await module.exports.sendContactEmail({ to: 'web@example.test', subject: 'Web', text: 'Code', client: 'web' });
  assert.equal(sent[0].from.address, 'coveyglobal@gmail.com');
  assert.equal(sent[0].from.name, 'COVEY');
  assert.equal(sent[1].from.address, 'studybirdsegypt@gmail.com');
  assert.equal(sent[1].from.name, 'Study Birds');
  assert.match(sent[0].html, /COVEY/);
  assert.match(sent[1].html, /email-assets\/web\/header\.png/);
});

test('Brevo payload uses the matching channel From address and branded HTML', async () => {
  const payloads = [];
  const module = { exports: {} };
  const https = { request: (_options, onResponse) => {
    let body = '';
    return {
      on() {}, setTimeout() {}, write(value) { body = value; },
      end() {
        payloads.push(JSON.parse(body));
        onResponse({ statusCode: 201, on(event, callback) {
          if (event === 'data') callback('{"messageId":"test"}');
          if (event === 'end') callback();
        } });
      },
    };
  } };
  const source = fs.readFileSync(path.join(__dirname, '../src/utils/mailer.js'), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    process: { env: {
      BREVO_API_KEY: 'test-api-key',
      APP_EMAIL_FROM: 'coveyglobal@gmail.com',
      WEB_EMAIL_FROM: 'studybirdsegypt@gmail.com',
    } },
    require: (name) => name === 'https' ? https : name === 'nodemailer'
      ? { createTransport() { throw new Error('SMTP is not used in this test'); } }
      : require(path.join(__dirname, '../src/utils', name)),
    String, Number, Boolean, Promise, Map, Buffer,
  });
  await module.exports.sendContactEmail({ to: 'app@example.test', subject: 'App', text: 'Code', client: 'mobile' });
  await module.exports.sendContactEmail({ to: 'web@example.test', subject: 'Web', text: 'Code', client: 'web' });
  assert.deepEqual(payloads.map(payload => payload.sender), [
    { name: 'COVEY', email: 'coveyglobal@gmail.com' },
    { name: 'Study Birds', email: 'studybirdsegypt@gmail.com' },
  ]);
  assert.match(payloads[0].htmlContent, /COVEY/);
  assert.match(payloads[1].htmlContent, /email-assets\/web\/header\.png/);
});

