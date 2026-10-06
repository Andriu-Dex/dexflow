const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const rateLimitAdapter = require('../src/integrations/rate-limit.adapter');
rateLimitAdapter.increment = async () => 1;

const authService = require('../src/services/auth.service');
const boardsService = require('../src/services/boards.service');
const columnsService = require('../src/services/columns.service');
const tasksService = require('../src/services/tasks.service');
const checklistsService = require('../src/services/checklists.service');
const commentsService = require('../src/services/comments.service');
const attachmentsService = require('../src/services/attachments.service');
const locationsService = require('../src/services/locations.service');
const settingsService = require('../src/services/settings.service');
const invitationsService = require('../src/services/invitations.service');
const membersService = require('../src/services/members.service');
const projectsService = require('../src/services/projects.service');
const customFieldsService = require('../src/services/custom-fields.service');
const planningService = require('../src/services/project-planning.service');
const dependenciesService = require('../src/services/card-dependencies.service');
const resourcesService = require('../src/services/project-resources.service');
const projectToolsService = require('../src/services/project-tools.service');
const userRepository = require('../src/repositories/users.repository');
const config = require('../src/config/env');
const originalRegister = authService.register;
const originalForgotPassword = authService.forgotPassword;
const originalListBoards = boardsService.listBoards;
const originalUpdateBoard = boardsService.updateBoard;
const originalGetAllColumns = columnsService.getAllColumns;
const originalGetAllTasks = tasksService.getAllActive;
const originalCopyTask = tasksService.copyTask;
const originalListChecklists = checklistsService.listChecklists;
const originalListTimeline = commentsService.listTimeline;
const originalListAttachments = attachmentsService.listAttachments;
const originalSearchLocations = locationsService.searchLocations;
const originalUpdateLocation = locationsService.updateLocation;
const originalGetSettings = settingsService.getSettings;
const originalCreateInvitation = invitationsService.createInvitation;
const originalAcceptInvitation = invitationsService.acceptInvitation;
const originalListMembers = membersService.listMembers;
const originalUpdateMemberRole = membersService.updateMemberRole;
const originalGetProject = projectsService.getProject;
const originalListProjectParticipants = projectsService.listParticipants;
const originalUpdateProject = projectsService.updateProject;
const originalListCustomFields = customFieldsService.listDefinitions;
const originalCreateCustomField = customFieldsService.createDefinition;
const originalListCardCustomFields = customFieldsService.listCardValues;
const originalUpdateCardCustomFields = customFieldsService.updateCardValues;
const originalListSprints = planningService.listSprints;
const originalCreateSprint = planningService.createSprint;
const originalGetCardPlanning = planningService.getCardPlanning;
const originalUpdateCardPlanning = planningService.updateCardPlanning;
const originalListCardDependencies = dependenciesService.listDependencies;
const originalUpdateCardDependencies = dependenciesService.updateDependencies;
const originalCreateProjectResource = resourcesService.createResource;
const originalUpdateCardResources = resourcesService.updateCardResources;
const originalListProjectTools = projectToolsService.listTools;
const originalListProjectViewCards = projectToolsService.listViewCards;
const originalIsTokenRevoked = userRepository.isTokenRevoked;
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
  boardsService.listBoards = originalListBoards;
  boardsService.updateBoard = originalUpdateBoard;
  columnsService.getAllColumns = originalGetAllColumns;
  tasksService.getAllActive = originalGetAllTasks;
  tasksService.copyTask = originalCopyTask;
  checklistsService.listChecklists = originalListChecklists;
  commentsService.listTimeline = originalListTimeline;
  attachmentsService.listAttachments = originalListAttachments;
  locationsService.searchLocations = originalSearchLocations;
  locationsService.updateLocation = originalUpdateLocation;
  settingsService.getSettings = originalGetSettings;
  invitationsService.createInvitation = originalCreateInvitation;
  invitationsService.acceptInvitation = originalAcceptInvitation;
  membersService.listMembers = originalListMembers;
  membersService.updateMemberRole = originalUpdateMemberRole;
  projectsService.getProject = originalGetProject;
  projectsService.listParticipants = originalListProjectParticipants;
  projectsService.updateProject = originalUpdateProject;
  customFieldsService.listDefinitions = originalListCustomFields;
  customFieldsService.createDefinition = originalCreateCustomField;
  customFieldsService.listCardValues = originalListCardCustomFields;
  customFieldsService.updateCardValues = originalUpdateCardCustomFields;
  planningService.listSprints = originalListSprints;
  planningService.createSprint = originalCreateSprint;
  planningService.getCardPlanning = originalGetCardPlanning;
  planningService.updateCardPlanning = originalUpdateCardPlanning;
  dependenciesService.listDependencies = originalListCardDependencies;
  dependenciesService.updateDependencies = originalUpdateCardDependencies;
  resourcesService.createResource = originalCreateProjectResource;
  resourcesService.updateCardResources = originalUpdateCardResources;
  projectToolsService.listTools = originalListProjectTools;
  projectToolsService.listViewCards = originalListProjectViewCards;
  userRepository.isTokenRevoked = originalIsTokenRevoked;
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

test('protected board routes reject invalid tokens without querying application data', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/1/tasks`, {
      headers: { Authorization: 'Bearer invalid-token' }
    });
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED_ERROR');
    assert.equal(body.error.message, 'Firma de token inválida.');
  });
});

test('legacy task routes without board context are no longer exposed', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(response.status, 404);
  });
});

test('board listing authenticates and returns the paginated API contract', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  boardsService.listBoards = async (userId, query) => {
    serviceInput = { userId, query };
    return {
      items: [{ id: 12, name: 'Tablero personal', role: 'owner' }],
      pagination: { limit: query.limit, offset: query.offset, has_more: false }
    };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards?limit=10&offset=20&archived=archived`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, query: { limit: 10, offset: 20, archived: 'archived' } });
    assert.equal(body.data.items[0].name, 'Tablero personal');
    assert.deepEqual(body.data.pagination, { limit: 10, offset: 20, has_more: false });
  });
});

test('board deletion requires a confirmation name and forwards authenticated context', async (context) => {
  const originalDelete = boardsService.deleteBoard;
  context.after(() => { boardsService.deleteBoard = originalDelete; });
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  boardsService.deleteBoard = async (...input) => { serviceInput = input; };
  const token = jwt.sign({ id: 7 }, config.jwt.secret, { expiresIn: '1h' });
  await withServer(async (baseUrl) => {
    const options = { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
    const invalid = await fetch(`${baseUrl}/api/boards/12`, { ...options, body: JSON.stringify({}) });
    assert.equal(invalid.status, 400);
    assert.equal(serviceInput, undefined);
    const valid = await fetch(`${baseUrl}/api/boards/12`, { ...options, body: JSON.stringify({ confirmation_name: 'Exact name ' }) });
    assert.equal(valid.status, 204);
    assert.deepEqual(serviceInput, [7, 12, 'Exact name ']);
  });
});

test('board updates validate input and pass the authenticated user', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  boardsService.updateBoard = async (userId, boardId, input) => {
    serviceInput = { userId, boardId, input };
    return { id: boardId, ...input };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: 'Proyecto actualizado',
        description: 'Nueva descripción',
        visibility: 'workspace'
      })
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      input: {
        name: 'Proyecto actualizado',
        description: 'Nueva descripción',
        visibility: 'workspace'
      }
    });
    assert.equal(body.data.name, 'Proyecto actualizado');
  });
});

test('nested column routes pass the validated board context to the service', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  columnsService.getAllColumns = async (userId, boardId) => {
    serviceInput = { userId, boardId };
    return [{ id: 3, board_id: boardId, name: 'Pendiente' }];
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/columns`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12 });
    assert.equal(body.data[0].board_id, 12);
  });
});

test('nested task routes pass the validated board context to the service', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  tasksService.getAllActive = async (userId, boardId) => {
    serviceInput = { userId, boardId };
    return [{ id: 9, board_id: boardId, name: 'Tarea compartida' }];
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12 });
    assert.equal(body.data[0].board_id, 12);
  });
});

test('card copy routes validate destinations and pass the authenticated context', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  tasksService.copyTask = async (userId, taskId, input, boardId) => {
    serviceInput = { userId, taskId, input, boardId };
    return {
      task: { id: 18, board_id: input.destination_board_id, name: input.name },
      destination_board_id: input.destination_board_id,
      source_archived: false,
      copied_discussion: false
    };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks/9/copy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        destination_board_id: 20,
        destination_column_id: 4,
        name: 'Copia segura'
      })
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.deepEqual(serviceInput, {
      userId: 7,
      taskId: 9,
      boardId: 12,
      input: {
        destination_board_id: 20,
        destination_column_id: 4,
        name: 'Copia segura'
      }
    });
    assert.equal(body.data.task.id, 18);
  });
});

test('nested checklist routes validate and pass the full board and task context', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  checklistsService.listChecklists = async (userId, boardId, taskId) => {
    serviceInput = { userId, boardId, taskId };
    return [{ id: 5, task_id: taskId, title: 'Entrega', items: [] }];
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks/9/checklists`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12, taskId: 9 });
    assert.equal(body.data[0].title, 'Entrega');
  });
});

test('card timeline routes validate pagination and pass authenticated context', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  commentsService.listTimeline = async (userId, boardId, taskId, query) => {
    serviceInput = { userId, boardId, taskId, query };
    return { items: [], pagination: { ...query, total: 0, has_more: false } };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks/9/timeline?limit=10&offset=5`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      taskId: 9,
      query: { limit: 10, offset: 5 }
    });
    assert.deepEqual(body.data.items, []);
  });
});

test('nested attachment routes pass the full authorized card context', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  attachmentsService.listAttachments = async (userId, boardId, taskId) => {
    serviceInput = { userId, boardId, taskId };
    return [{ id: 4, task_id: taskId, display_name: 'Informe.pdf' }];
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks/9/attachments`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12, taskId: 9 });
    assert.equal(body.data[0].display_name, 'Informe.pdf');
  });
});

test('location routes validate input and pass authenticated card context', async () => {
  const calls = [];
  userRepository.isTokenRevoked = async () => false;
  locationsService.searchLocations = async (userId, boardId, taskId, query) => {
    calls.push({ operation: 'search', userId, boardId, taskId, query });
    return { items: [], provider_available: false };
  };
  locationsService.updateLocation = async (userId, boardId, taskId, input) => {
    calls.push({ operation: 'update', userId, boardId, taskId, input });
    return { id: taskId, address_text: input.address_text, latitude: null, longitude: null };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const searchResponse = await fetch(
      `${baseUrl}/api/boards/12/tasks/9/location-suggestions?query=Quito%20centro`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const updateResponse = await fetch(`${baseUrl}/api/boards/12/tasks/9/location`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ address_text: '  Frente al parque  ' })
    });
    const updateBody = await updateResponse.json();

    assert.equal(searchResponse.status, 200);
    assert.equal(updateResponse.status, 200);
    assert.deepEqual(calls, [
      { operation: 'search', userId: 7, boardId: 12, taskId: 9, query: 'Quito centro' },
      {
        operation: 'update',
        userId: 7,
        boardId: 12,
        taskId: 9,
        input: { address_text: 'Frente al parque' }
      }
    ]);
    assert.equal(updateBody.data.address_text, 'Frente al parque');
  });
});

test('nested settings routes pass user and board context to the service', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  settingsService.getSettings = async (userId, boardId) => {
    serviceInput = { userId, boardId };
    return { preferences: null, color_rules: [] };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/settings`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12 });
    assert.deepEqual(body.data.color_rules, []);
  });
});

test('board invitation routes normalize email and pass authenticated board context', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  invitationsService.createInvitation = async (userId, boardId, input) => {
    serviceInput = { userId, boardId, input };
    return { message: 'Invitación procesada.' };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/invitations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: '  INVITADA@EXAMPLE.COM ', role: 'viewer' })
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      input: {
        email: 'invitada@example.com',
        role: 'viewer',
        expires_in_days: 7,
        delivery_method: 'email'
      }
    });
    assert.equal(body.data.message, 'Invitación procesada.');
  });
});

test('shareable invitation links do not require an email address', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  invitationsService.createInvitation = async (userId, boardId, input) => {
    serviceInput = { userId, boardId, input };
    return { invitation_url: 'https://dexflow.example.test/login.html?invitation=token' };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/invitations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ delivery_method: 'link', role: 'member', expires_in_days: 30 })
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      input: { delivery_method: 'link', role: 'member', expires_in_days: 30 }
    });
    assert.match(body.data.invitation_url, /^https:\/\//);
  });
});

test('invitation acceptance rejects malformed tokens before the service', async () => {
  let serviceCalled = false;
  userRepository.isTokenRevoked = async () => false;
  invitationsService.acceptInvitation = async () => {
    serviceCalled = true;
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ token: 'not-a-valid-token' })
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(serviceCalled, false);
  });
});

test('member listing passes authenticated user and board pagination to the service', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  membersService.listMembers = async (userId, boardId, query) => {
    serviceInput = { userId, boardId, query };
    return {
      items: [{ user_id: 7, role: 'owner', name: 'Ana' }],
      pagination: { limit: query.limit, offset: query.offset, has_more: false }
    };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/members?limit=20&offset=5`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      query: { limit: 20, offset: 5 }
    });
    assert.equal(body.data.items[0].role, 'owner');
  });
});

test('member role updates reject owner assignment before calling the service', async () => {
  let serviceCalled = false;
  userRepository.isTokenRevoked = async () => false;
  membersService.updateMemberRole = async () => {
    serviceCalled = true;
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/members/9`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ role: 'owner' })
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(serviceCalled, false);
  });
});

test('project profile route passes authenticated board context to the service', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  projectsService.getProject = async (userId, boardId) => {
    serviceInput = { userId, boardId };
    return { settings: { project_name: 'Proyecto académico' }, can_edit: true };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/project`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, { userId: 7, boardId: 12 });
    assert.equal(body.data.settings.project_name, 'Proyecto académico');
  });
});

test('project participant route normalizes bounded pagination', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  projectsService.listParticipants = async (userId, boardId, query) => {
    serviceInput = { userId, boardId, query };
    return { items: [], pagination: { ...query, has_more: false } };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/project/participants?limit=25&offset=50`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      query: { limit: 25, offset: 50 }
    });
    assert.deepEqual(body.data.pagination, { limit: 25, offset: 50, has_more: false });
  });
});

test('project update validates and normalizes settings before the service', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  projectsService.updateProject = async (userId, boardId, settings) => {
    serviceInput = { userId, boardId, settings };
    return settings;
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/project`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        project_name: 'Proyecto académico',
        organization: null,
        course: null,
        group_name: null,
        methodology: 'Scrum',
        project_start: '2026-09-01',
        project_end: '2026-11-30',
        currency: 'usd',
        timezone: 'America/Guayaquil',
        work_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        hours_per_workday: '8',
        weekends_non_working: true,
        status_snapshot_date: null,
        status_snapshot_purpose: null,
        project_manager_participant_id: '21',
        reviewer_participant_id: null
      })
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(serviceInput.userId, 7);
    assert.equal(serviceInput.boardId, 12);
    assert.equal(serviceInput.settings.currency, 'USD');
    assert.equal(serviceInput.settings.hours_per_workday, 8);
    assert.equal(serviceInput.settings.project_manager_participant_id, 21);
    assert.equal(body.data.project_name, 'Proyecto académico');
  });
});

test('custom field creation validates definitions and normalizes options', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  customFieldsService.createDefinition = async (userId, boardId, definition) => {
    serviceInput = { userId, boardId, definition };
    return { id: 31, ...definition };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/custom-fields`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: 'Estado externo',
        field_type: 'select',
        is_required: true,
        options: ['Pendiente', 'Finalizado'],
        min_value: null,
        max_value: null
      })
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(serviceInput.userId, 7);
    assert.equal(serviceInput.boardId, 12);
    assert.deepEqual(serviceInput.definition.options, [
      { value: 'Pendiente', label: 'Pendiente' },
      { value: 'Finalizado', label: 'Finalizado' }
    ]);
    assert.equal(body.data.id, 31);
  });
});

test('card custom field routes preserve typed values and board context', async () => {
  let updateInput;
  userRepository.isTokenRevoked = async () => false;
  customFieldsService.listCardValues = async (userId, boardId, taskId) => ({
    fields: [{ id: 31, field_type: 'number', value: 25 }],
    can_edit: true,
    context: { userId, boardId, taskId }
  });
  customFieldsService.updateCardValues = async (...input) => {
    updateInput = input;
    return [{ id: 31, value: 50 }];
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const readResponse = await fetch(`${baseUrl}/api/boards/12/tasks/8/custom-fields`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const readBody = await readResponse.json();
    assert.equal(readResponse.status, 200);
    assert.deepEqual(readBody.data.context, { userId: 7, boardId: 12, taskId: 8 });

    const updateResponse = await fetch(`${baseUrl}/api/boards/12/tasks/8/custom-fields`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: [{ field_id: '31', value: 50 }] })
    });
    assert.equal(updateResponse.status, 200);
    assert.deepEqual(updateInput, [7, 12, 8, [{ field_id: 31, value: 50 }]]);
  });
});

test('sprint creation validates dates and passes authenticated board context', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  planningService.createSprint = async (userId, boardId, sprint) => {
    serviceInput = { userId, boardId, sprint };
    return { id: 41, ...sprint };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/sprints`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: 'Sprint 1',
        start_date: '2026-09-01',
        end_date: '2026-09-15',
        report_date: '2026-09-16',
        sprint_type: 'regular',
        report_name: 'Informe de avance',
        status: 'planned'
      })
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(serviceInput.userId, 7);
    assert.equal(serviceInput.boardId, 12);
    assert.equal(serviceInput.sprint.status, 'planned');
    assert.equal(body.data.id, 41);
  });
});

test('card planning route keeps acceptance separate from completion', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  planningService.updateCardPlanning = async (userId, boardId, taskId, planning) => {
    serviceInput = { userId, boardId, taskId, planning };
    return {
      task_id: taskId,
      completed_at: '2026-09-10T00:00:00Z',
      ...planning
    };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks/8/project-planning`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        card_type: 'activity',
        sprint_ids: ['41'],
        deliverable: {
          title: 'Documento técnico',
          is_required: true,
          classification: 'activity_deliverable',
          counts_as_deliverable: true,
          evidence_required: ['PDF firmado'],
          acceptance_status: 'pending_review',
          reviewer_participant_id: '51',
          reviewed_at: null,
          review_comments: null
        }
      })
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput.planning.sprint_ids, [41]);
    assert.equal(serviceInput.planning.deliverable.reviewer_participant_id, 51);
    assert.equal(Object.hasOwn(serviceInput.planning, 'completed_at'), false);
    assert.ok(body.data.completed_at);
    assert.equal(body.data.deliverable.acceptance_status, 'pending_review');
  });
});

test('card dependency routes normalize ids and reject duplicate predecessors', async () => {
  let serviceInput;
  userRepository.isTokenRevoked = async () => false;
  dependenciesService.updateDependencies = async (userId, boardId, taskId, dependencies) => {
    serviceInput = { userId, boardId, taskId, dependencies };
    return { predecessors: dependencies, successors: [], can_edit: true };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/boards/12/tasks/8/dependencies`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        dependencies: [{ predecessor_task_id: '7', dependency_type: 'finish_to_start' }]
      })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(serviceInput, {
      userId: 7,
      boardId: 12,
      taskId: 8,
      dependencies: [{ predecessor_task_id: 7, dependency_type: 'finish_to_start' }]
    });

    const duplicateResponse = await fetch(`${baseUrl}/api/boards/12/tasks/8/dependencies`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        dependencies: [
          { predecessor_task_id: 7, dependency_type: 'finish_to_start' },
          { predecessor_task_id: 7, dependency_type: 'finish_to_start' }
        ]
      })
    });
    assert.equal(duplicateResponse.status, 400);
  });
});

test('project resource routes normalize catalog and card assignments', async () => {
  let created;
  let assigned;
  userRepository.isTokenRevoked = async () => false;
  resourcesService.createResource = async (userId, boardId, resource) => {
    created = { userId, boardId, resource }; return { id: 4, ...resource };
  };
  resourcesService.updateCardResources = async (userId, boardId, taskId, ids) => {
    assigned = { userId, boardId, taskId, ids }; return { selected: [], available: [], can_edit: true };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });
  await withServer(async (baseUrl) => {
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const createResponse = await fetch(`${baseUrl}/api/boards/12/resources`, {
      method: 'POST', headers, body: JSON.stringify({
        name: 'PostgreSQL', resource_type: 'software', cost_model: 'gratuito', is_critical: true
      })
    });
    assert.equal(createResponse.status, 201);
    assert.equal(created.boardId, 12);
    const assignmentResponse = await fetch(`${baseUrl}/api/boards/12/tasks/8/resources`, {
      method: 'PUT', headers, body: JSON.stringify({ resource_ids: ['4'] })
    });
    assert.equal(assignmentResponse.status, 200);
    assert.deepEqual(assigned, { userId: 7, boardId: 12, taskId: 8, ids: [4] });
  });
});

test('project tool routes validate ids and pass authenticated board context', async () => {
  const calls = [];
  userRepository.isTokenRevoked = async () => false;
  projectToolsService.listTools = async (userId, boardId) => {
    calls.push({ operation: 'tools', userId, boardId });
    return { views: [], policies: [], automations: [] };
  };
  projectToolsService.listViewCards = async (userId, boardId, viewId) => {
    calls.push({ operation: 'view', userId, boardId, viewId });
    return { view: { id: viewId }, cards: [] };
  };
  const token = jwt.sign({ id: 7, email: 'ana@example.com' }, config.jwt.secret, { expiresIn: '1h' });

  await withServer(async (baseUrl) => {
    const headers = { Authorization: `Bearer ${token}` };
    const toolsResponse = await fetch(`${baseUrl}/api/boards/12/project-tools`, { headers });
    const viewResponse = await fetch(`${baseUrl}/api/boards/12/project-tools/views/9/cards`, { headers });
    const invalidResponse = await fetch(`${baseUrl}/api/boards/12/project-tools/views/invalid/cards`, { headers });

    assert.equal(toolsResponse.status, 200);
    assert.equal(viewResponse.status, 200);
    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(calls, [
      { operation: 'tools', userId: 7, boardId: 12 },
      { operation: 'view', userId: 7, boardId: 12, viewId: 9 }
    ]);
  });
});
