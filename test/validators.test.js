const test = require('node:test');
const assert = require('node:assert/strict');
const { idParamSchema, columnSchema } = require('../src/validators/catalog.schemas');
const { reorderTaskSchema, transferTaskSchema } = require('../src/validators/task.schemas');
const boardSchemas = require('../src/validators/board.schemas');
const settingsSchemas = require('../src/validators/settings.schemas');
const invitationSchemas = require('../src/validators/invitation.schemas');
const memberSchemas = require('../src/validators/member.schemas');
const locationSchemas = require('../src/validators/location.schemas');

test('idParamSchema converts route ids to positive integers', () => {
  const result = idParamSchema.parse({ params: { id: '42' } });
  assert.equal(result.params.id, 42);
});

test('reorderTaskSchema rejects negative positions', () => {
  assert.throws(() => reorderTaskSchema.parse({
    body: { column_id: 1, position_order: -1 }
  }));
});

test('transferTaskSchema requires valid destination ids and bounds optional names', () => {
  assert.deepEqual(transferTaskSchema.parse({
    body: {
      destination_board_id: 8,
      destination_column_id: 3,
      name: 'Copia'
    }
  }).body, {
    destination_board_id: 8,
    destination_column_id: 3,
    name: 'Copia'
  });
  assert.throws(() => transferTaskSchema.parse({
    body: { destination_board_id: 8, destination_column_id: 0 }
  }));
});

test('columnSchema only accepts safe hexadecimal colors', () => {
  assert.doesNotThrow(() => columnSchema.parse({
    body: { name: 'Pendiente', color: '#12aBcF' }
  }));
  assert.throws(() => columnSchema.parse({
    body: { name: 'Pendiente', color: 'red; background:url(javascript:alert(1))' }
  }));
});

test('board schemas coerce ids and apply safe pagination defaults', () => {
  assert.deepEqual(
    boardSchemas.boardIdParamSchema.parse({ params: { boardId: '12' } }).params,
    { boardId: 12 }
  );
  assert.deepEqual(
    boardSchemas.listBoardsSchema.parse({ query: {} }).query,
    { limit: 50, offset: 0, archived: 'all' }
  );
  assert.equal(boardSchemas.listBoardsSchema.safeParse({ query: { archived: 'invalid' } }).success, false);
});

test('board creation accepts only supported visibility values', () => {
  const result = boardSchemas.createBoardSchema.safeParse({
    body: {
      workspace_id: 2,
      name: 'Proyecto',
      visibility: 'secret'
    }
  });
  assert.equal(result.success, false);
});

test('board duplication validates its name and card-copy option', () => {
  assert.deepEqual(boardSchemas.duplicateBoardSchema.parse({
    body: { name: 'Proyecto (copia)' }
  }).body, {
    name: 'Proyecto (copia)',
    include_cards: true
  });
  assert.throws(() => boardSchemas.duplicateBoardSchema.parse({
    body: { name: '  ', include_cards: true }
  }));
});

test('settings schemas bound opacity, URLs and the number of color rules', () => {
  assert.doesNotThrow(() => settingsSchemas.settingsSchema.parse({
    body: {
      background_type: 'image',
      background_value: 'https://example.com/background.png',
      background_opacity: 85,
      custom_image_url: 'https://example.com/background.png',
      color_rules_enabled: true,
      last_view: 'kanban'
    }
  }));
  assert.throws(() => settingsSchemas.settingsSchema.parse({
    body: {
      background_type: 'image',
      background_opacity: 101,
      custom_image_url: 'javascript:alert(1)',
      color_rules_enabled: true
    }
  }));
  assert.throws(() => settingsSchemas.colorRulesSchema.parse({
    body: {
      rules: Array.from({ length: 51 }, () => ({
        target: 'subject',
        column_name: 'Materia',
        value_text: 'Diseño',
        color: '#123456'
      }))
    }
  }));
  assert.equal(settingsSchemas.settingsSchema.parse({
    body: {
      background_type: 'default',
      background_opacity: 85,
      color_rules_enabled: false,
      last_view: 'map'
    }
  }).body.last_view, 'map');
});

test('invitation schemas normalize email and reject unsupported roles or tokens', () => {
  assert.deepEqual(invitationSchemas.createInvitationSchema.parse({
    params: { boardId: '12' },
    body: { email: '  PERSONA@EXAMPLE.COM ', role: 'member' }
  }), {
    params: { boardId: 12 },
    body: {
      email: 'persona@example.com',
      role: 'member',
      expires_in_days: 7,
      delivery_method: 'email'
    }
  });
  assert.throws(() => invitationSchemas.createInvitationSchema.parse({
    params: { boardId: '12' },
    body: { email: 'persona@example.com', role: 'owner' }
  }));
  assert.throws(() => invitationSchemas.acceptInvitationSchema.parse({
    body: { token: 'short-token' }
  }));
  assert.deepEqual(invitationSchemas.createInvitationSchema.parse({
    params: { boardId: '12' },
    body: { delivery_method: 'link', role: 'viewer', expires_in_days: 30 }
  }).body, {
    delivery_method: 'link',
    role: 'viewer',
    expires_in_days: 30
  });
  assert.throws(() => invitationSchemas.createInvitationSchema.parse({
    params: { boardId: '12' },
    body: {
      delivery_method: 'link',
      email: 'persona@example.com',
      role: 'member'
    }
  }));
  assert.deepEqual(invitationSchemas.resendInvitationSchema.parse({
    params: { boardId: '12', invitationId: '31' },
    body: { expires_in_days: '1' }
  }), {
    params: { boardId: 12, invitationId: 31 },
    body: { expires_in_days: 1 }
  });
});

test('member schemas validate pagination, ids and assignable roles', () => {
  assert.deepEqual(memberSchemas.listMembersSchema.parse({
    params: { boardId: '12' },
    query: {}
  }), {
    params: { boardId: 12 },
    query: { limit: 50, offset: 0 }
  });
  assert.deepEqual(memberSchemas.updateMemberRoleSchema.parse({
    params: { boardId: '12', memberId: '9' },
    body: { role: 'viewer' }
  }).body, { role: 'viewer' });
  assert.throws(() => memberSchemas.updateMemberRoleSchema.parse({
    params: { boardId: '12', memberId: '9' },
    body: { role: 'owner' }
  }));
});

test('location schemas accept text-only addresses and bounded searches', () => {
  assert.deepEqual(locationSchemas.searchLocationSchema.parse({
    query: { query: '  Quito centro  ' }
  }).query, { query: 'Quito centro' });
  assert.deepEqual(locationSchemas.updateLocationSchema.parse({
    body: { address_text: '  Frente al parque  ' }
  }).body, { address_text: 'Frente al parque' });
  assert.deepEqual(locationSchemas.updateLocationSchema.parse({
    body: { address_text: null }
  }).body, { address_text: null });
  assert.throws(() => locationSchemas.searchLocationSchema.parse({
    query: { query: 'ab' }
  }));
  assert.throws(() => locationSchemas.updateLocationSchema.parse({
    body: { address_text: '' }
  }));
});

test('task schema accepts unique board member assignments only', () => {
  const valid = require('../src/validators/task.schemas').taskSchema.parse({
    body: {
      name: 'Tarea compartida',
      column_id: 4,
      member_ids: [7, 9]
    }
  });
  assert.deepEqual(valid.body.member_ids, [7, 9]);
  assert.throws(() => require('../src/validators/task.schemas').taskSchema.parse({
    body: {
      name: 'Tarea compartida',
      column_id: 4,
      member_ids: [7, 7]
    }
  }));
});

test('task schema validates operational dates, timezone and reminders', () => {
  const taskSchema = require('../src/validators/task.schemas').taskSchema;
  const valid = taskSchema.parse({
    body: {
      name: 'Preparar lanzamiento',
      description: 'Coordinar la entrega con el equipo.',
      column_id: 4,
      start_at: '2026-09-20T14:00:00.000Z',
      due_at: '2026-09-21T18:30:00.000Z',
      timezone: 'America/Guayaquil',
      reminder_minutes_before: 60,
      is_completed: false
    }
  });
  assert.equal(valid.body.timezone, 'America/Guayaquil');
  assert.equal(valid.body.reminder_minutes_before, 60);

  assert.throws(() => taskSchema.parse({
    body: {
      name: 'Fechas invertidas',
      column_id: 4,
      start_at: '2026-09-22T14:00:00.000Z',
      due_at: '2026-09-21T14:00:00.000Z'
    }
  }));
  assert.throws(() => taskSchema.parse({
    body: {
      name: 'Recordatorio sin fecha',
      column_id: 4,
      reminder_minutes_before: 15
    }
  }));
  assert.throws(() => taskSchema.parse({
    body: {
      name: 'Zona inválida',
      column_id: 4,
      timezone: 'Planeta/Inexistente'
    }
  }));
});

test('task schema accepts only safe optional cover colors', () => {
  const taskSchema = require('../src/validators/task.schemas').taskSchema;
  assert.equal(taskSchema.parse({
    body: {
      name: 'Tarjeta con portada',
      column_id: 4,
      cover_color: '#a25ddc'
    }
  }).body.cover_color, '#a25ddc');
  assert.equal(taskSchema.parse({
    body: {
      name: 'Tarjeta sin portada',
      column_id: 4,
      cover_color: null
    }
  }).body.cover_color, null);
  assert.throws(() => taskSchema.parse({
    body: {
      name: 'Portada insegura',
      column_id: 4,
      cover_color: 'red; background:url(javascript:alert(1))'
    }
  }));
});

test('label schemas accept safe colors and unique task label ids', () => {
  const catalogSchemas = require('../src/validators/catalog.schemas');
  const taskSchema = require('../src/validators/task.schemas').taskSchema;
  assert.deepEqual(catalogSchemas.labelSchema.parse({
    body: { name: '  Cliente  ', color: '#12abEF' }
  }).body, { name: 'Cliente', color: '#12abEF' });
  assert.throws(() => catalogSchemas.labelSchema.parse({
    body: { name: 'Etiqueta', color: 'red' }
  }));
  assert.throws(() => taskSchema.parse({
    body: { name: 'Tarea', column_id: 4, label_ids: [2, 2] }
  }));
});

test('archived task pagination is bounded', () => {
  const schema = require('../src/validators/task.schemas').archivedTasksSchema;
  assert.deepEqual(schema.parse({ query: {} }).query, { limit: 50, offset: 0 });
  assert.throws(() => schema.parse({ query: { limit: '101', offset: '0' } }));
});

test('checklist schemas validate nested ids, assignments and dates', () => {
  const schemas = require('../src/validators/checklist.schemas');
  const params = schemas.itemParamsSchema.parse({
    params: { boardId: '2', taskId: '3', checklistId: '4', itemId: '5' }
  });
  assert.deepEqual(params.params, { boardId: 2, taskId: 3, checklistId: 4, itemId: 5 });
  const item = schemas.createChecklistItemSchema.parse({
    body: {
      title: '  Confirmar entrega  ',
      assignee_id: 7,
      due_at: '2026-10-08T16:30:00.000Z'
    }
  });
  assert.equal(item.body.title, 'Confirmar entrega');
  assert.throws(() => schemas.updateChecklistItemSchema.parse({ body: {} }));
  assert.throws(() => schemas.createChecklistItemSchema.parse({
    body: { title: 'Fecha inválida', due_at: 'mañana' }
  }));
});

test('comment schemas bound content, mentions and timeline pagination', () => {
  const schemas = require('../src/validators/comment.schemas');
  const comment = schemas.commentBodySchema.parse({
    body: {
      content: '  Hola @Ana  ',
      mentioned_user_ids: [7, 9]
    }
  });
  assert.deepEqual(comment.body, {
    content: 'Hola @Ana',
    mentioned_user_ids: [7, 9]
  });
  assert.throws(() => schemas.commentBodySchema.parse({
    body: { content: 'Duplicado', mentioned_user_ids: [7, 7] }
  }));
  assert.throws(() => schemas.commentBodySchema.parse({
    body: { content: '   ', mentioned_user_ids: [] }
  }));
  assert.deepEqual(schemas.timelineSchema.parse({
    params: { boardId: '2', taskId: '3' },
    query: {}
  }), {
    params: { boardId: 2, taskId: 3 },
    query: { limit: 25, offset: 0 }
  });
});

test('attachment schemas accept web links without embedded credentials', () => {
  const schemas = require('../src/validators/attachment.schemas');
  assert.deepEqual(schemas.externalLinkSchema.parse({
    params: { boardId: '2', taskId: '3' },
    body: { display_name: '  Diseño  ', url: 'https://example.test/design' }
  }).body, {
    display_name: 'Diseño',
    url: 'https://example.test/design'
  });
  assert.throws(() => schemas.externalLinkSchema.parse({
    params: { boardId: '2', taskId: '3' },
    body: { display_name: 'Credenciales', url: 'https://user:secret@example.test/file' }
  }));
  assert.throws(() => schemas.externalLinkSchema.parse({
    params: { boardId: '2', taskId: '3' },
    body: { display_name: 'Script', url: 'javascript:alert(1)' }
  }));
});
