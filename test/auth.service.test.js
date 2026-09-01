const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const config = require('../src/config/env');
const pool = require('../src/config/database');
const userRepository = require('../src/repositories/users.repository');
const emailAdapter = require('../src/integrations/email.adapter');
const logger = require('../src/utils/logger');
const authService = require('../src/services/auth.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

function useTransactionClient(context, query) {
  let released = false;
  replaceMethod(context, pool, 'connect', async () => ({
    query,
    release() {
      released = true;
    }
  }));
  return () => released;
}

test('register creates the user and defaults in one transaction', async (context) => {
  const statements = [];
  let createdUserInput;

  replaceMethod(context, userRepository, 'findByEmail', async () => null);
  replaceMethod(context, userRepository, 'create', async (input) => {
    createdUserInput = input;
    return { id: 8, email: input.email, name: input.name, avatar_url: null };
  });
  const wasReleased = useTransactionClient(context, async (sql) => {
    const statement = sql.replace(/\s+/g, ' ').trim();
    statements.push(statement);
    if (statement.startsWith('INSERT INTO workspaces')) {
      return { rows: [{ id: 30, owner_id: 8, name: 'Espacio de Ana Torres' }], rowCount: 1 };
    }
    if (statement.startsWith('INSERT INTO boards')) {
      return { rows: [{ id: 40, workspace_id: 30, owner_id: 8, name: 'Tablero personal' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });

  const result = await authService.register({
    name: 'Ana Torres',
    email: 'ana@example.com',
    password: 'secreto-seguro'
  });

  assert.equal(statements[0], 'BEGIN');
  assert.equal(statements.at(-1), 'COMMIT');
  assert.equal(statements.some(statement => statement.startsWith('INSERT INTO workspaces')), true);
  assert.equal(statements.some(statement => statement.startsWith('INSERT INTO workspace_members')), true);
  assert.equal(statements.some(statement => statement.startsWith('INSERT INTO boards')), true);
  assert.equal(statements.some(statement => statement.startsWith('INSERT INTO board_members')), true);
  assert.equal(statements.some(statement => statement.includes("'Tareas generales'")), true);
  assert.equal(statements.some(statement => statement.includes("'Crítica'")), true);
  assert.equal(await bcrypt.compare('secreto-seguro', createdUserInput.password_hash), true);
  assert.equal(jwt.verify(result.token, config.jwt.secret).id, 8);
  assert.deepEqual(result.user, {
    id: 8,
    email: 'ana@example.com',
    name: 'Ana Torres',
    avatarUrl: null
  });
  assert.equal(wasReleased(), true);
});

test('register rolls back when default data cannot be created', async (context) => {
  const statements = [];

  replaceMethod(context, userRepository, 'findByEmail', async () => null);
  replaceMethod(context, userRepository, 'create', async () => ({
    id: 8,
    email: 'ana@example.com',
    name: 'Ana Torres'
  }));
  const wasReleased = useTransactionClient(context, async (sql) => {
    const statement = sql.replace(/\s+/g, ' ').trim();
    statements.push(statement);
    if (statement.startsWith('INSERT INTO workspaces')) {
      return { rows: [{ id: 30, owner_id: 8, name: 'Espacio de Ana Torres' }], rowCount: 1 };
    }
    if (statement.startsWith('INSERT INTO boards')) {
      return { rows: [{ id: 40, workspace_id: 30, owner_id: 8, name: 'Tablero personal' }], rowCount: 1 };
    }
    if (statement.startsWith('INSERT INTO subjects')) throw new Error('seed failed');
    return { rows: [], rowCount: 0 };
  });

  await assert.rejects(authService.register({
    name: 'Ana Torres',
    email: 'ana@example.com',
    password: 'secreto-seguro'
  }), /seed failed/);

  assert.equal(statements.at(-1), 'ROLLBACK');
  assert.equal(wasReleased(), true);
});

test('login returns the same generic error for absent and Google-only accounts', async (context) => {
  replaceMethod(context, userRepository, 'findByEmail', async () => null);
  await assert.rejects(
    authService.login({ email: 'missing@example.com', password: 'incorrecta' }),
    /Credenciales incorrectas/
  );

  userRepository.findByEmail = async () => ({ password_hash: null });
  await assert.rejects(
    authService.login({ email: 'google@example.com', password: 'incorrecta' }),
    /Credenciales incorrectas/
  );
});

test('login returns a signed token for valid credentials', async (context) => {
  const passwordHash = await bcrypt.hash('secreto-seguro', 4);
  replaceMethod(context, userRepository, 'findByEmail', async () => ({
    id: 11,
    email: 'ana@example.com',
    name: 'Ana Torres',
    password_hash: passwordHash,
    avatar_url: null
  }));

  const result = await authService.login({
    email: 'ana@example.com',
    password: 'secreto-seguro'
  });

  assert.equal(result.user.id, 11);
  assert.equal(jwt.verify(result.token, config.jwt.secret).id, 11);
});

test('forgotPassword does not reveal absent or Google-only accounts', async (context) => {
  let resetUpdated = false;
  replaceMethod(context, userRepository, 'updateResetToken', async () => {
    resetUpdated = true;
  });
  replaceMethod(context, userRepository, 'findByEmail', async () => null);

  assert.equal(await authService.forgotPassword({ email: 'missing@example.com' }), undefined);
  userRepository.findByEmail = async () => ({ id: 2, password_hash: null });
  assert.equal(await authService.forgotPassword({ email: 'google@example.com' }), undefined);
  assert.equal(resetUpdated, false);
});

test('forgotPassword stores a hash and emails the single-use token', async (context) => {
  let storedHash;
  let storedExpiration;
  let emailInput;

  replaceMethod(context, userRepository, 'findByEmail', async () => ({
    id: 9,
    email: 'ana@example.com',
    name: 'Ana Torres',
    password_hash: 'existing-hash'
  }));
  replaceMethod(context, userRepository, 'updateResetToken', async (userId, hash, expiration) => {
    assert.equal(userId, 9);
    storedHash = hash;
    storedExpiration = expiration;
  });
  replaceMethod(context, emailAdapter, 'sendPasswordResetEmail', async (input) => {
    emailInput = input;
  });

  const result = await authService.forgotPassword({ email: 'ana@example.com' });

  assert.equal(result, undefined);
  assert.equal(emailInput.recipient, 'ana@example.com');
  assert.equal(emailInput.recipientName, 'Ana Torres');
  assert.equal(
    storedHash,
    crypto.createHash('sha256').update(emailInput.token).digest('hex')
  );
  assert.equal(storedHash.includes(emailInput.token), false);
  assert.equal(storedExpiration > new Date(), true);
});

test('forgotPassword invalidates a token when email delivery fails', async (context) => {
  let clearedUserId;
  let loggedFailure = false;

  replaceMethod(context, userRepository, 'findByEmail', async () => ({
    id: 12,
    email: 'ana@example.com',
    name: 'Ana Torres',
    password_hash: 'existing-hash'
  }));
  replaceMethod(context, userRepository, 'updateResetToken', async () => {});
  replaceMethod(context, userRepository, 'clearResetToken', async (userId) => {
    clearedUserId = userId;
  });
  replaceMethod(context, emailAdapter, 'sendPasswordResetEmail', async () => {
    throw new Error('provider unavailable');
  });
  replaceMethod(context, logger, 'error', (message) => {
    loggedFailure = message === 'Password reset email delivery failed';
  });

  assert.equal(await authService.forgotPassword({ email: 'ana@example.com' }), undefined);
  assert.equal(clearedUserId, 12);
  assert.equal(loggedFailure, true);
});

test('logout revokes a valid token and propagates persistence failures', async (context) => {
  const token = jwt.sign({ id: 3, email: 'user@example.com' }, config.jwt.secret, { expiresIn: '1h' });
  let revokedToken;
  replaceMethod(context, userRepository, 'revokeToken', async (value) => {
    revokedToken = value;
  });

  await authService.logout(token);
  assert.equal(revokedToken, token);

  userRepository.revokeToken = async () => {
    throw new Error('database unavailable');
  };
  await assert.rejects(authService.logout(token), /database unavailable/);
});

test('resetPassword replaces the password for a valid unexpired token', async (context) => {
  let passwordHash;
  replaceMethod(context, userRepository, 'findByResetTokenHash', async () => ({
    id: 14,
    reset_token_expires: new Date(Date.now() + 60_000)
  }));
  replaceMethod(context, userRepository, 'updatePassword', async (userId, value) => {
    assert.equal(userId, 14);
    passwordHash = value;
  });

  await authService.resetPassword({ token: 'valid-reset-token', newPassword: 'nuevo-secreto' });
  assert.equal(await bcrypt.compare('nuevo-secreto', passwordHash), true);
});

test('resetPassword rejects expired tokens without updating credentials', async (context) => {
  let passwordUpdated = false;
  replaceMethod(context, userRepository, 'findByResetTokenHash', async () => ({
    id: 14,
    reset_token_expires: new Date(Date.now() - 60_000)
  }));
  replaceMethod(context, userRepository, 'updatePassword', async () => {
    passwordUpdated = true;
  });

  await assert.rejects(
    authService.resetPassword({ token: 'expired-reset-token', newPassword: 'nuevo-secreto' }),
    /inválido o ha expirado/
  );
  assert.equal(passwordUpdated, false);
});
