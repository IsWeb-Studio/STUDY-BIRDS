const https     = require("https");
const nodemailer = require("nodemailer");
const { renderBrandedEmail } = require('./brandedEmail');

// ─── Brevo REST API (primary) ────────────────────────────────────────────────
const BREVO_API_KEY      = String(process.env.BREVO_API_KEY      || "").trim();
const BREVO_SENDER_EMAIL = String(process.env.BREVO_SENDER_EMAIL || process.env.SMTP_FROM || "").trim();

// ─── SMTP fallback ────────────────────────────────────────────────────────────
const SMTP_HOST = String(process.env.SMTP_HOST || "").trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = String(process.env.SMTP_USER || "").trim();
const SMTP_PASS = String(process.env.SMTP_PASS || "").trim();
const SMTP_FROM = String(process.env.SMTP_FROM || SMTP_USER || "").trim();

const DEFAULT_SENDERS = {
  mobile: { email: 'coveyglobal@gmail.com', name: 'COVEY' },
  web: { email: 'studybirdsegypt@gmail.com', name: 'Study Birds' },
};
const KNOWN_WEB_ORIGINS = [
  'https://studybirds.net',
  'https://www.studybirds.net',
  'https://study-birds1.onrender.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function normalizeClient(client) {
  return client === 'web' ? 'web' : 'mobile';
}

function getEmailClient(req) {
  const requested = String(req?.headers?.['x-study-birds-client'] || '').trim().toLowerCase();
  if (requested === 'web' || requested === 'mobile') return requested;
  const origin = String(req?.headers?.origin || '').trim().replace(/\/+$/, '').toLowerCase();
  if (!origin) return 'mobile';
  const webOrigins = [...KNOWN_WEB_ORIGINS, process.env.CLIENT_URL, process.env.CLIENT_URLS]
    .filter(Boolean).flatMap(value => value.split(','))
    .map(value => value.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean);
  return webOrigins.includes(origin) ? 'web' : 'mobile';
}

function getSender(client) {
  const channel = normalizeClient(client);
  const prefix = channel === 'web' ? 'WEB' : 'APP';
  const fallback = DEFAULT_SENDERS[channel];
  return {
    email: String(process.env[`${prefix}_EMAIL_FROM`] ||
      (channel === 'mobile' ? BREVO_SENDER_EMAIL || SMTP_FROM || SMTP_USER : fallback.email) || fallback.email).trim(),
    name: String(process.env[`${prefix}_SENDER_NAME`] || fallback.name).trim(),
  };
}

const isBrevoConfigured = () => Boolean(BREVO_API_KEY);
function isSmtpConfigured(client = 'mobile') {
  return Boolean(SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS && getSender(client).email);
}
function isMailerConfigured(client = 'mobile') {
  return Boolean(getSender(client).email && (isBrevoConfigured() || isSmtpConfigured(client)));
}

// ─── Brevo transactional email via REST API ───────────────────────────────────
function _sendWithBrevo({ to, replyTo, subject, text, html, sender }) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      sender,
      to:          [{ email: to }],
      ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      subject,
      ...(text ? { textContent: text } : {}),
      ...(html ? { htmlContent: html } : {}),
    });

    const req = https.request(
      {
        hostname: "api.brevo.com",
        path:     "/v3/smtp/email",
        method:   "POST",
        headers:  {
          "accept":         "application/json",
          "api-key":        BREVO_API_KEY,
          "content-type":   "application/json",
          "content-length": Buffer.byteLength(payload),
        },
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try { resolve(JSON.parse(body)); } catch { resolve({}); }
          } else {
            reject(new Error(`Brevo API error ${res.statusCode}: ${body}`));
          }
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(15000, () => req.destroy(new Error('Email provider timed out')));
    req.write(payload);
    req.end();
  });
}

// ─── SMTP fallback via nodemailer ─────────────────────────────────────────────
let _smtpTransporter = null;
function _getSmtpTransporter() {
  if (!_smtpTransporter) {
    _smtpTransporter = nodemailer.createTransport({
      host:   SMTP_HOST,
      port:   SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth:   { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return _smtpTransporter;
}

// ─── Public API ───────────────────────────────────────────────────────────────
const sendContactEmail = async ({ to, replyTo, subject, text, html, emailContent, client = 'mobile' }) => {
  const channel = normalizeClient(client);
  const sender = getSender(channel);
  if (!isMailerConfigured(channel)) {
    throw new Error("Email delivery is not configured on the server");
  }
  html = renderBrandedEmail({ subject, text, html, emailContent, client: channel });
  if (isBrevoConfigured()) {
    return _sendWithBrevo({ to, replyTo, subject, text, html, sender });
  }
  return _getSmtpTransporter().sendMail({
    from: { name: sender.name, address: sender.email },
    to, replyTo, subject, text, html,
  });
};

module.exports = { getEmailClient, isMailerConfigured, sendContactEmail };
