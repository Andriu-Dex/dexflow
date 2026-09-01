const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const rateLimitAdapter = require('../src/integrations/rate-limit.adapter');
rateLimitAdapter.increment = async () => 1;

const authService = require('../src/services/auth.service');
const originalRegister = authService.register;
const originalForgotPassword = authService.forgotPassword;
authService.register = async (input) => ({
  user: { id: 1, name: input.name, email: input.email, avatarUrl: null },
  token: 'test-token'
});

const app = require('../src/app');
const pool = require('../src/config/database');

async function withServer(callback) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test.after(async () => {
  authService.register = originalRegister;
  authService.forgotPassword = originalForgotPassword;
  await pool.end();
});

test('registration validates input and returns errors in Spanish', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'invalid', password: 'short' })
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(body.error.message, 'Los datos enviados no son válidos.');
    assert.equal(Array.isArray(body.error.details), true);
  });
});

test('registration normalizes a valid email before calling the service', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ana Torres',
        email: '  ANA@EXAMPLE.COM ',
        password: 'secreto-seguro'
      })
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.data.user.email, 'ana@example.com');
  });
});

test('password recovery returns a generic message without exposing a token', async () => {
  let serviceInput;
  authService.forgotPassword = async (input) => {
    serviceInput = input;
  };

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: '  ANA@EXAMPLE.COM ' })
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { email: 'ana@example.com' });
    assert.equal(typeof body.data.message, 'string');
    assert.equal(JSON.stringify(body).includes('token'), false);
  });
});

test('password reset rejects malformed tokens before calling the service', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'visible-or-short-token', newPassword: 'nuevo-secreto' })
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(body.error.message, 'Los datos enviados no son válidos.');
  });
});

test('protected routes reject invalid tokens without querying application data', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: 'Bearer invalid-token' }
    });
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED_ERROR');
    assert.equal(body.error.message, 'Firma de token inválida.');
  });
});
