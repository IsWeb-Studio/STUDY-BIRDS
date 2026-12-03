const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g,
  (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function publicOrigin(value, fallback) {
  try {
    const url = new URL(value || fallback);
    return ['https:', 'http:'].includes(url.protocol) ? url.origin : fallback;
  } catch { return fallback; }
}

const websiteOrigin = () => publicOrigin(process.env.SITE_URL, 'https://studybirds.net');
const assetOrigin = () => publicOrigin(process.env.EMAIL_ASSET_ORIGIN, 'https://study-birds1.onrender.com');

// Journey CTA block shown in every email below the main content.
function _journeyBlock(site) {
  return `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;margin-top:28px;border-radius:14px;overflow:hidden;background:linear-gradient(135deg,#0c223a 0%,#1a3a5c 100%)">
<tr><td style="padding:26px 24px;text-align:center">
  <p style="margin:0 0 6px;color:#ff8a00;font-size:12px;font-weight:bold;letter-spacing:1.5px">COVEY</p>
  <h2 style="margin:0 0 10px;color:#ffffff;font-size:20px;line-height:1.5">ابدأ رحلتك الدراسية الآن</h2>
  <p style="margin:0 0 20px;color:#b8cfe8;font-size:14px;line-height:1.8">
    نساعدك في الالتحاق بأفضل الجامعات حول العالم — من التقديم حتى وصولك.<br>
    تركيا · جورجيا · ماليزيا · المملكة المتحدة · أمريكا · كندا وأكثر.
  </p>
  <table role="presentation" align="center" cellspacing="0" cellpadding="0"><tr>
    <td bgcolor="#ff8a00" style="border-radius:10px">
      <a href="${site}/apply" style="display:inline-block;padding:13px 30px;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px">قدّم على رحلتك الآن ←</a>
    </td>
  </tr></table>
  <p style="margin:16px 0 0;color:#7a9fc0;font-size:12px">مجاناً · بدون التزام · نتابعك خطوة بخطوة</p>
</td></tr>
</table>`;
}

function renderCoveyEmail({ subject, text = '', html, emailContent = {} }) {
  const site = websiteOrigin();
  const assets = assetOrigin();
  // Version image URLs so mail proxies do not reuse the previous branding.
  const backgroundImage = `${assets}/email-assets/header.png?v=20261030`;
  const logoImage = `${assets}/email-assets/logo.png?v=20261030`;
  const title = emailContent.title || subject || 'رسالة من COVEY';
  const recipientName = emailContent.recipientName ? `أهلاً ${escapeHtml(emailContent.recipientName)}،` : 'أهلاً،';
  const body = html || `<p style="margin:0;line-height:1.9;white-space:pre-line">${escapeHtml(emailContent.bodyText ?? text)}</p>`;
  const rows = (emailContent.details || []).map(([label, value]) => `<tr>
    <td style="padding:13px 16px;border-bottom:1px solid #e8edf3;color:#63758a;width:35%;vertical-align:top">${escapeHtml(label)}</td>
    <td style="padding:13px 16px;border-bottom:1px solid #e8edf3;color:#0c223a;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(value)}</td></tr>`).join('');
  const code = emailContent.code ? `<div dir="ltr" style="margin:22px 0;padding:20px;border:1px solid #ffdaa7;border-radius:12px;background:#fff7ed;text-align:center;font-size:32px;letter-spacing:8px;font-weight:bold;color:#0c223a">${escapeHtml(emailContent.code)}</div>` : '';
  let action = '';
  if (emailContent.actionPath && /^\/(?!\/)/.test(emailContent.actionPath)) {
    action = `<table role="presentation" align="center" style="margin:26px auto"><tr><td bgcolor="#ff8a00" style="border-radius:10px;text-align:center"><a href="${escapeHtml(site + emailContent.actionPath)}" style="display:inline-block;padding:15px 32px;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px">${escapeHtml(emailContent.actionLabel || 'فتح حسابي')}</a></td></tr></table>`;
  }
  // Skip the journey block for transactional-only emails (e.g. admin alerts).
  const showJourney = emailContent.showJourney !== false;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#eaf4fc;font-family:Arial,Tahoma,sans-serif;color:#34465b">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(emailContent.preview || title)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#eaf4fc" style="table-layout:fixed;width:100%"><tr><td align="center" background="${escapeHtml(backgroundImage)}" style="padding:32px 12px;background-color:#eaf4fc;background-image:url('${escapeHtml(backgroundImage)}');background-position:center top;background-repeat:no-repeat;background-size:cover">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;table-layout:fixed;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden">
<tr><td bgcolor="#ffffff"><a href="${site}"><img src="${escapeHtml(backgroundImage)}" width="600" alt="Welcome to COVEY — Your journey to a brighter future starts here." style="display:block;width:100%;height:auto;border:0"></a></td></tr>
<tr><td dir="rtl" bgcolor="#ffffff" style="padding:28px 24px 16px;text-align:right;background-color:#ffffff">
<p style="margin:0 0 6px;color:#63758a;font-size:14px;line-height:1.7">${recipientName}</p>
<h1 style="margin:0 0 18px;font-size:24px;line-height:1.5;color:#0c223a">${escapeHtml(title)}</h1>
${body}${code}
${rows ? `<table width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;margin-top:22px;border:1px solid #e8edf3;border-radius:10px;font-size:14px;text-align:right">${rows}</table>` : ''}
${action}
<p style="margin:22px 0 8px;line-height:1.8;color:#63758a;font-size:14px">مع أطيب التحيات،<br><strong style="color:#0c223a">فريق COVEY</strong></p>
${showJourney ? _journeyBlock(site) : ''}
</td></tr>
<tr><td align="center" style="padding:22px 24px;border-top:1px solid #e8edf3;background:#f8fafc">
  <img src="${escapeHtml(logoImage)}" width="180" alt="COVEY — Your Future. Our Guidance. Worldwide." style="display:block;width:180px;max-width:100%;border:0;height:auto;margin:0 auto 10px">
  <a href="${site}" style="color:#0c223a;font-size:13px;text-decoration:none">${escapeHtml(new URL(site).hostname)}</a>
  <p style="margin:8px 0 0;color:#7a8a9c;font-size:11px">Your Future. Our Guidance. Worldwide.</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

function renderStudyBirdsEmail({ subject, text = '', html, emailContent = {} }) {
  const site = websiteOrigin();
  const assets = assetOrigin();
  const headerImage = `${assets}/email-assets/web/header.png?v=20261203`;
  const logoImage = `${assets}/email-assets/web/logo.png?v=20261203`;
  const title = emailContent.title || subject || 'رسالة من Study Birds';
  const name = emailContent.recipientName
    ? `أهلاً ${escapeHtml(emailContent.recipientName)}،`
    : 'أهلاً،';
  const body = html || `<p style="margin:0;line-height:1.9;white-space:pre-line">${escapeHtml(emailContent.bodyText ?? text)}</p>`;
  const code = emailContent.code
    ? `<div dir="ltr" style="margin:24px 0;padding:24px 12px;border:1px solid #76531f;border-radius:18px;background:#302a20;text-align:center;font-size:42px;letter-spacing:10px;font-weight:bold;color:#fff">${escapeHtml(emailContent.code)}</div>`
    : '';
  const details = (emailContent.details || []).map(([label, value]) => `<tr>
    <td style="padding:12px;border-bottom:1px solid #383a40;color:#aeb4bf">${escapeHtml(label)}</td>
    <td style="padding:12px;border-bottom:1px solid #383a40;color:#fff;font-weight:bold">${escapeHtml(value)}</td>
  </tr>`).join('');
  let action = '';
  if (emailContent.actionPath && /^\/(?!\/)/.test(emailContent.actionPath)) {
    action = `<p style="margin:24px 0;text-align:center"><a href="${escapeHtml(site + emailContent.actionPath)}" style="display:inline-block;padding:14px 28px;border-radius:10px;background:#f47a00;color:#fff;text-decoration:none;font-weight:bold">${escapeHtml(emailContent.actionLabel || 'فتح حسابي')}</a></p>`;
  }
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#111214;font-family:Arial,Tahoma,sans-serif;color:#f6f7f9">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(emailContent.preview || title)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#111214" style="width:100%;table-layout:fixed;background:#111214"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#202226" style="width:100%;max-width:600px;table-layout:fixed;background:#202226;border:1px solid #30343a;border-radius:18px;overflow:hidden">
<tr><td bgcolor="#fff"><a href="${site}" style="display:block"><img src="${escapeHtml(headerImage)}" width="600" alt="Welcome to Study Birds — Your journey to a brighter future starts here." style="display:block;width:100%;height:auto;border:0"></a></td></tr>
<tr><td dir="rtl" style="padding:30px 28px 34px;text-align:right;background:#202226">
<p style="margin:0 0 24px;color:#e7953d;font-size:18px;font-weight:bold;letter-spacing:1px">STUDY BIRDS · معك في كل خطوة</p>
<p style="margin:0 0 18px;color:#d7dbe2;font-size:18px;line-height:1.7">${name}</p>
<h1 style="margin:0 0 22px;color:#fff;font-size:32px;line-height:1.5">${escapeHtml(title)}</h1>
${body}${code}
${details ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:20px;border-collapse:collapse;text-align:right">${details}</table>` : ''}
${action}
<p style="margin:28px 0 0;color:#d7dbe2;font-size:18px;line-height:1.9">مع أطيب التحيات،<br><strong style="color:#fff">فريق Study Birds</strong></p>
</td></tr>
<tr><td align="center" style="padding:26px 20px 30px;border-top:1px solid #393c42;background:#202226">
<div style="display:inline-block;padding:10px 18px;background:#fff;border-radius:4px"><img src="${escapeHtml(logoImage)}" width="190" alt="Study Birds — Your Future. Our Guidance. Worldwide." style="display:block;width:190px;max-width:100%;height:auto;border:0"></div>
<p style="margin:18px 0 8px"><a href="${site}" style="color:#f5f5f5;font-size:17px;text-decoration:none">${escapeHtml(new URL(site).hostname)}</a></p>
<p style="margin:0;color:#969ca7;font-size:14px">Your Future. Our Guidance. Worldwide.</p>
</td></tr></table></td></tr></table></body></html>`;
}

function renderBrandedEmail(options) {
  return options.client === 'web' || options.emailContent?.client === 'web'
    ? renderStudyBirdsEmail(options)
    : renderCoveyEmail(options);
}

module.exports = { escapeHtml, renderBrandedEmail, renderCoveyEmail, renderStudyBirdsEmail, websiteOrigin };
