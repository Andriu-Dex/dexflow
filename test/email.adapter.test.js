const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';
process.env.SMTP_HOST = 'smtp.example.test';
process.env.SMTP_PORT = '587';
process.env.SMTP_USER = 'mailer@example.test';
process.env.SMTP_PASS = 'test-application-password';
process.env.SMTP_FROM = 'DexFlow <mailer@example.test>';
process.env.APP_BASE_URL = 'https://dexflow.example.test';

const nodemailer = require('nodemailer');
const originalCreateTransport = nodemailer.createTransport;
let transportOptions;
let sendMailImplementation;

nodemailer.createTransport = (options) => {
  transportOptions = options;
  return {
    sendMail(message) {
      return sendMailImplementation(message);
    }
  };
};

const emailAdapter = require('../src/integrations/email.adapter');

test.after(() => {
  nodemailer.createTransport = originalCreateTransport;
});

test('password reset email uses SMTP with mandatory STARTTLS on port 587', async () => {
  let message;
  sendMailImplementation = async (input) => {
    message = input;
  };

  await emailAdapter.sendPasswordResetEmail({
    recipient: 'ana@example.com',
    recipientName: '<Ana>',
    token: 'single-use-token'
  });

  assert.equal(transportOptions.host, 'smtp.example.test');
  assert.equal(transportOptions.port, 587);
  assert.equal(transportOptions.secure, false);
  assert.equal(transportOptions.requireTLS, true);
  assert.deepEqual(transportOptions.auth, {
    user: 'mailer@example.test',
    pass: 'test-application-password'
  });
  assert.equal(message.from, 'DexFlow <mailer@example.test>');
  assert.equal(message.to, 'ana@example.com');
  assert.match(message.html, /&lt;Ana&gt;/);
  assert.match(message.html, /login\.html\?token=single-use-token/);
  assert.match(message.text, /login\.html\?token=single-use-token/);
});

test('password reset email propagates SMTP delivery errors', async () => {
  sendMailImplementation = async () => {
    throw new Error('SMTP temporarily unavailable');
  };

  await assert.rejects(
    emailAdapter.sendPasswordResetEmail({
      recipient: 'ana@example.com',
      recipientName: 'Ana',
      token: 'single-use-token'
    }),
    /SMTP temporarily unavailable/
  );
});

test('board invitation email contains the single-use link and escapes visible content', async () => {
  let message;
  sendMailImplementation = async (input) => {
    message = input;
  };

  await emailAdapter.sendBoardInvitationEmail({
    recipient: 'invitada@example.com',
    inviterName: '<Ana>',
    boardName: 'Producto & ventas',
    role: 'member',
    token: 'invitation-token',
    expiresAt: new Date('2026-09-09T15:00:00.000Z')
  });

  assert.equal(message.to, 'invitada@example.com');
  assert.equal(message.subject, 'Te invitaron a un tablero de DexFlow');
  assert.match(message.html, /&lt;Ana&gt;/);
  assert.match(message.html, /Producto &amp; ventas/);
  assert.match(message.html, /login\.html\?invitation=invitation-token/);
  assert.match(message.text, /login\.html\?invitation=invitation-token/);
  assert.equal(message.html.includes('token_hash'), false);
});
