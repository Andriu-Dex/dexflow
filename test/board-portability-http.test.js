const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const rateLimitAdapter = require('../src/integrations/rate-limit.adapter');
const userRepository = require('../src/repositories/users.repository');
const portabilityService = require('../src/services/board-portability.service');
const { ValidationError } = require('../src/errors/AppError');
const config = require('../src/config/env');
const pool = require('../src/config/database');

rateLimitAdapter.increment = async () => 1;
userRepository.isTokenRevoked = async () => false;

const originalMethods = {
  exportBoard: portabilityService.exportBoard,
  previewImport: portabilityService.previewImport,
  importBoard: portabilityService.importBoard,
  isTokenRevoked: userRepository.isTokenRevoked
};
const app = require('../src/app');

async function withServer(callback) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await callback(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function authenticationHeader() {
  return `Bearer ${jwt.sign({ id: 7, email: 'owner@example.test' }, config.jwt.secret, { expiresIn: '1h' })}`;
}

test.after(async () => {
  Object.assign(portabilityService, originalMethods);
  await pool.end();
});

test('board export returns a downloadable JSON document', async () => {
  let serviceInput;
  portabilityService.exportBoard = async (userId, boardId) => {
    serviceInput = { userId, boardId };
    return {
      fileName: 'proyecto-2026-09-17.json',
      contents: '{"format":"dexflow-board"}\n'
    };
  };

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/export`, {
      headers: { Authorization: authenticationHeader() }
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/json/);
    assert.equal(response.headers.get('content-disposition'), 'attachment; filename="proyecto-2026-09-17.json"');
    assert.equal(await response.text(), '{"format":"dexflow-board"}\n');
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12 });
  });
});

test('preview receives the untouched document and normalized workspace query', async () => {
  const raw = '{\n  "format": "dexflow-board"\n}';
  let serviceInput;
  portabilityService.previewImport = async (...input) => {
    serviceInput = input;
    return { canImport: true, previewToken: 'signed-preview' };
  };

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/import/preview?workspace_id=15`, {
      method: 'POST',
      headers: {
        Authorization: authenticationHeader(),
        'Content-Type': 'application/json',
        'X-Import-Filename': 'Mi%20tablero.json',
        'X-Import-Mime': 'application/json'
      },
      body: raw
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, [
      7,
      15,
      raw,
      { fileName: 'Mi%20tablero.json', mimeType: 'application/json' }
    ]);
    assert.equal(body.data.previewToken, 'signed-preview');
  });
});

test('confirmed import passes the preview token and returns 201', async () => {
  const raw = '{"format":"dexflow-board"}';
  let serviceInput;
  portabilityService.importBoard = async (...input) => {
    serviceInput = input;
    return { board: { id: 33, name: 'Importado' }, counts: { cards: 1 }, warnings: [] };
  };

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/import?workspace_id=15`, {
      method: 'POST',
      headers: {
        Authorization: authenticationHeader(),
        'Content-Type': 'application/json',
        'X-Import-Filename': 'tablero.json',
        'X-Import-Mime': 'application/json',
        'X-Import-Token': 'signed-preview'
      },
      body: raw
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.deepEqual(serviceInput, [
      7,
      15,
      raw,
      'signed-preview',
      { fileName: 'tablero.json', mimeType: 'application/json' }
    ]);
    assert.equal(body.data.board.id, 33);
  });
});

test('import validation responses provide a safe correction topic without technical paths', async () => {
  portabilityService.previewImport = async () => {
    throw new ValidationError(
      'El correo electrónico de “Responsable del proyecto” no es válido. Usa un correo válido o déjalo como null.',
      'members'
    );
  };

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/import/preview?workspace_id=15`, {
      method: 'POST',
      headers: {
        Authorization: authenticationHeader(),
        'Content-Type': 'application/json',
        'X-Import-Filename': 'proyecto.json',
        'X-Import-Mime': 'application/json'
      },
      body: '{"project":"Ejemplo"}'
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.help_topic, 'members');
    assert.doesNotMatch(body.error.message, /board\.members|expected string/);
  });
});
