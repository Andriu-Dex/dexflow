const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const config = require('../src/config/env');
const userRepository = require('../src/repositories/users.repository');
const authenticate = require('../src/middlewares/authenticate.middleware');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

async function runMiddleware(request) {
  return await new Promise((resolve) => {
    authenticate(request, {}, (error) => resolve(error));
  });
}

test('authenticate accepts a valid non-revoked token', async (context) => {
  replaceMethod(context, userRepository, 'isTokenRevoked', async () => false);
  const token = jwt.sign({ id: 4, email: 'user@example.com' }, config.jwt.secret, { expiresIn: '1h' });
  const request = { headers: { authorization: `Bearer ${token}` } };

  assert.equal(await runMiddleware(request), undefined);
  assert.equal(request.user.id, 4);
  assert.equal(request.token, token);
});

test('authenticate rejects a revoked token', async (context) => {
  replaceMethod(context, userRepository, 'isTokenRevoked', async () => true);
  const token = jwt.sign({ id: 4 }, config.jwt.secret, { expiresIn: '1h' });
  const error = await runMiddleware({ headers: { authorization: `Bearer ${token}` } });

  assert.equal(error.statusCode, 401);
  assert.match(error.message, /revocado/);
});

test('authenticate rejects an invalid token without querying the blacklist', async (context) => {
  let blacklistQueried = false;
  replaceMethod(context, userRepository, 'isTokenRevoked', async () => {
    blacklistQueried = true;
    return false;
  });

  const error = await runMiddleware({ headers: { authorization: 'Bearer invalid-token' } });
  assert.equal(error.statusCode, 401);
  assert.equal(blacklistQueried, false);
});
