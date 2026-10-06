const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DATABASE_URL ||= 'postgres://test:test@localhost:5432/test';
process.env.JWT_SECRET ||= 'migration-test-secret';
const { createChecksum, matchesMigrationChecksum } = require('../src/database/migrate');

test('migration checksums tolerate Windows line endings but reject SQL changes', () => {
  const sql = 'CREATE TABLE example (id INTEGER);\n-- Comment\n';
  const windowsSql = sql.replace(/\n/g, '\r\n');
  assert.ok(matchesMigrationChecksum(windowsSql, createChecksum(sql)));
  assert.ok(matchesMigrationChecksum(sql, createChecksum(windowsSql)));
  assert.equal(matchesMigrationChecksum(sql.replace('INTEGER', 'TEXT'), createChecksum(sql)), false);
  assert.equal(matchesMigrationChecksum(sql + 'DROP TABLE example;', createChecksum(sql)), false);
});
