const nodemailer = require('nodemailer');
const config = require('../config/env');

let transporter;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function createResetUrl(token) {
  const resetUrl = new URL('/login.html', config.email.appBaseUrl);
  resetUrl.searchParams.set('token', token);
  return resetUrl.toString();
}

async function sendPasswordResetEmail({ recipient, recipientName, token }) {
  if (!config.email.host || !config.email.port || !config.email.user || !config.email.password) {
    throw new Error('Email delivery is not configured');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.port === 465,
      requireTLS: config.email.port !== 465,
      auth: {
        user: config.email.user,
        pass: config.email.password
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000
    });
  }

  const resetUrl = createResetUrl(token);
  const safeName = escapeHtml(recipientName || '');
  const safeResetUrl = escapeHtml(resetUrl);
  await transporter.sendMail({
    from: config.email.from,
    to: recipient,
    subject: 'Restablece tu contraseña de DexFlow',
    text: `Hola${recipientName ? ` ${recipientName}` : ''}. Abre este enlace para restablecer tu contraseña: ${resetUrl}. El enlace vence en una hora.`,
    html: `<p>Hola${safeName ? ` ${safeName}` : ''}.</p><p>Recibimos una solicitud para restablecer tu contraseña de DexFlow.</p><p><a href="${safeResetUrl}">Restablecer contraseña</a></p><p>El enlace vence en una hora. Si no realizaste esta solicitud, puedes ignorar este mensaje.</p>`
  });
}

module.exports = {
  sendPasswordResetEmail
};
