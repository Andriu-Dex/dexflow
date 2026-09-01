const test = require('node:test');
const assert = require('node:assert/strict');

function loadLogger(environment) {
  const loggerPath = require.resolve('../src/utils/logger');
  delete require.cache[loggerPath];
  process.env.NODE_ENV = environment;
  return require(loggerPath);
}

test('production logs serialize metadata without exposing error messages', (context) => {
  const originalEnvironment = process.env.NODE_ENV;
  const originalConsoleError = console.error;
  let output;

  context.after(() => {
    process.env.NODE_ENV = originalEnvironment;
    console.error = originalConsoleError;
    delete require.cache[require.resolve('../src/utils/logger')];
  });

  console.error = (message) => {
    output = message;
  };

  const logger = loadLogger('production');
  logger.error('Database operation failed', new Error('password=secret-value'), {
    operation: 'query'
  });

  const entry = JSON.parse(output);
  assert.equal(entry.level, 'error');
  assert.equal(entry.message, 'Database operation failed');
  assert.equal(entry.operation, 'query');
  assert.deepEqual(entry.error, { name: 'Error' });
  assert.equal(output.includes('secret-value'), false);
});
