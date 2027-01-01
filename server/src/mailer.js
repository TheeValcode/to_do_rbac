const APP_NAME = 'TASK MANAGER';
const BRAND = '#0f766e';
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const configured = Boolean(
  process.env.BREVO_API_KEY && process.env.MAIL_FROM
);

if (!configured) {
  console.error('Email is disabled: BREVO_API_KEY and MAIL_FROM are required.');
}

function getSender() {
  const raw = process.env.MAIL_FROM.trim();
  const match = raw.match(/^(.*?)\s*<([^<>]+)>$/);

  if (match) {
    return {
      name: match[1].replace(/^["']|["']$/g, '').trim() || APP_NAME,
      email: match[2].trim(),
    };
  }

  return {
    name: APP_NAME,
    email: raw,
  };
}

async function sendEmail({ to, subject, text, html }) {
  if (!configured) return false;

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: getSender(),
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(
      `Brevo API error ${response.status}: ${responseText.slice(0, 500)}`
    );
  }

  let data = {};
  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    // Brevo accepted the request but returned an unreadable response.
  }

  console.log('Email accepted by Brevo:', data.messageId || 'Message ID unavailable');
  return true;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[character]);
}

function button(url, label) {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;background:${BRAND};border-radius:8px;color:#ffffff;font-size:15px;font-weight:700;line-height:24px;padding:13px 22px;text-decoration:none;">${escapeHtml(label)}</a>`;
}

function emailLayout({
  preheader,
  eyebrow,
  title,
  content,
  action,
  actionLabel,
  footer = 'You are receiving this email because it relates to your TASK MANAGER account.',
}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="margin:0;background:#f1f5f9;color:#172033;font-family:Arial,Helvetica,sans-serif;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f1f5f9;"><tr><td align="center" style="padding:32px 16px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;"><tr><td style="background:${BRAND};padding:24px 32px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.2px;">${APP_NAME}</td><td align="right" style="color:#ccfbf1;font-size:12px;">Workspace updates</td></tr></table></td></tr><tr><td style="padding:36px 32px 28px;"><p style="margin:0 0 12px;color:${BRAND};font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">${escapeHtml(eyebrow)}</p><h1 style="margin:0 0 16px;color:#172033;font-size:28px;line-height:36px;">${escapeHtml(title)}</h1><div style="color:#475569;font-size:15px;line-height:24px;">${content}</div>${action ? `<div style="margin-top:28px;">${button(action, actionLabel)}</div>` : ''}</td></tr><tr><td style="border-top:1px solid #e2e8f0;padding:22px 32px;background:#f8fafc;color:#64748b;font-size:12px;line-height:19px;">${escapeHtml(footer)}<br><span style="color:#94a3b8;">© ${new Date().getFullYear()} ${APP_NAME}</span></td></tr></table><p style="margin:16px 0 0;color:#94a3b8;font-size:11px;">Please do not reply to this automated email.</p></td></tr></table></body></html>`;
}

export async function sendSecurityLink({ to, url, subject }) {
  const html = emailLayout({
    preheader: 'A secure account action is waiting for you.',
    eyebrow: 'Account security',
    title: subject,
    content: '<p style="margin:0;">Use the secure button below to continue. For your protection, this link expires after the allowed time.</p>',
    action: url,
    actionLabel: 'Continue securely',
    footer: 'If you did not request this, you can safely ignore this email.',
  });

  await sendEmail({
    to,
    subject,
    text: `Use this secure link within the allowed time: ${url}`,
    html,
  });

  return true;
}

export async function sendWelcomeEmail({ to, setupUrl, verificationUrl }) {
  const html = emailLayout({
    preheader: 'Your TASK MANAGER account is ready to set up.',
    eyebrow: 'Welcome aboard',
    title: 'Set up your account',
    content: '<p style="margin:0 0 16px;">Your TASK MANAGER account has been created. Verify your email address first, then create your password to get started.</p><p style="margin:0 0 8px;font-weight:700;color:#172033;">Step 1: Verify your email</p><p style="margin:0 0 16px;">This confirms that this email address belongs to you.</p><div style="margin-bottom:22px;">' + button(verificationUrl, 'Verify email') + '</div><p style="margin:0 0 8px;font-weight:700;color:#172033;">Step 2: Create your password</p><p style="margin:0;">Choose a strong password for future sign-ins.</p>',
    action: setupUrl,
    actionLabel: 'Create password',
    footer: 'If you were not expecting this invitation, please contact your workspace administrator.',
  });

  const text = `Welcome to ${APP_NAME}.\n\nVerify your email: ${verificationUrl}\n\nCreate your password: ${setupUrl}`;

  await sendEmail({
    to,
    subject: `Welcome to ${APP_NAME}`,
    text,
    html,
  });

  return true;
}

export async function sendTaskEmail({ to, subject, body }) {
  const safeBody = escapeHtml(body).replace(/\n/g, '<br>');

  const html = emailLayout({
    preheader: subject,
    eyebrow: 'Task notification',
    title: subject,
    content: `<p style="margin:0;">${safeBody}</p>`,
  });

  await sendEmail({
    to,
    subject,
    text: body,
    html,
  });

  return true;
}
