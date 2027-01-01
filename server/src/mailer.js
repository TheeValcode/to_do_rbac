import nodemailer from 'nodemailer';

const configured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
const transporter = configured ? nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } }) : null;

export async function sendSecurityLink({ to, url, subject }) {
  if (!transporter) return false;
  await transporter.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text: `Use this secure link within the allowed time: ${url}`, html: `<p>Use this secure link within the allowed time:</p><p><a href="${url}">${url}</a></p>` });
  return true;
}

export async function sendWelcomeEmail({ to, setupUrl, verificationUrl }) {
  if (!transporter) return false;
  await transporter.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject: 'Welcome to Todo RBAC', text: `Welcome to Todo RBAC. Verify your email: ${verificationUrl}\nCreate your password: ${setupUrl}`, html: `<h2>Welcome to Todo RBAC</h2><p><a href="${verificationUrl}">Verify your email</a></p><p><a href="${setupUrl}">Create your password</a></p>` });
  return true;
}

export async function sendTaskEmail({ to, subject, body }) {
  if (!transporter) return false;
  await transporter.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text: body, html: `<p>${body}</p>` });
  return true;
}
