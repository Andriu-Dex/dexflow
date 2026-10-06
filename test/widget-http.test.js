const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'widget-test-secret';
const app = require('../src/app');
const jwt = require('jsonwebtoken');
const config = require('../src/config/env');
const users = require('../src/repositories/users.repository');
const repository = require('../src/repositories/widget.repository');
const pool = require('../src/config/database');

test('widget HTTP authenticates, validates and uses only the authenticated user', async (context) => {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const originals = { revoked: users.isTokenRevoked, find: repository.find, save: repository.save };
  const calls = [];
  users.isTokenRevoked = async () => false;
  repository.find = async (userId) => { calls.push(['read', userId]); return null; };
  repository.save = async (userId, preferences) => { calls.push(['save', userId]); return preferences; };
  context.after(async () => {
    users.isTokenRevoked = originals.revoked;
    repository.find = originals.find;
    repository.save = originals.save;
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });
  const url = `http://127.0.0.1:${server.address().port}/api/widget`;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ id: 73 }, config.jwt.secret)}` };
  assert.equal((await fetch(url)).status, 401);
  assert.deepEqual(await (await fetch(url, { headers })).json(), { data: null });
  const preferences = { images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'], effect: 'fall', duration: 2.5, intensity: 3 };
  assert.equal((await fetch(url, { method: 'PUT', headers, body: JSON.stringify(preferences) })).status, 200);
  for (const invalid of [{ ...preferences, user_id: 1 }, { ...preferences, intensity: 6 }, { ...preferences, duration: 9 }, { ...preferences, images: ['javascript:alert(1)'] }, { ...preferences, images: ['https://evil.example/image.jpg'] }]) {
    assert.equal((await fetch(url, { method: 'PUT', headers, body: JSON.stringify(invalid) })).status, 400);
  }
  assert.deepEqual(calls, [['read', 73], ['save', 73]]);
});
