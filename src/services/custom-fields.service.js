const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const customFieldsRepository = require('../repositories/custom-fields.repository');
const projectsRepository = require('../repositories/projects.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { ConflictError, NotFoundError, ValidationError } = require('../errors/AppError');

async function runTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function translateDefinitionConflict(error) {
  if (error.code === '23505') {
    throw new ConflictError('Ya existe un campo personalizado u opción con ese nombre.');
  }
  throw error;
}

async function listDefinitions(userId, boardId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  return {
    items: await customFieldsRepository.listDefinitions(boardId),
    can_manage: ['owner', 'admin'].includes(board.role) && !board.is_archived
  };
}

async function createDefinition(userId, boardId, input) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  try {
    return await runTransaction(async (client) => {
      await customFieldsRepository.lockBoard(boardId, client);
      const position = await customFieldsRepository.getNextPosition(boardId, client);
      if (position >= 100) {
        throw new ValidationError('El tablero alcanzó el límite de 100 campos personalizados.');
      }
      const created = await customFieldsRepository.createDefinition(
        boardId,
        userId,
        input,
        position,
        client
      );
      await customFieldsRepository.replaceOptions(boardId, created.id, input.options, client);
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'custom_field.created',
      metadata: { field_id: created.id, field_type: input.field_type }
      }, client);
      return customFieldsRepository.findDefinition(boardId, created.id, client);
    });
  } catch (error) {
    return translateDefinitionConflict(error);
  }
}

async function updateDefinition(userId, boardId, fieldId, input) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  try {
    return await runTransaction(async (client) => {
      const existing = await customFieldsRepository.findDefinition(boardId, fieldId, client);
      if (!existing) throw new NotFoundError('Campo personalizado no encontrado.');
      if (existing.field_type !== input.field_type) {
        throw new ValidationError('No puedes cambiar el tipo de un campo que ya existe.');
      }
      const nextOptions = new Set(input.options.map((option) => option.value));
      const removedOptions = existing.options
        .map((option) => option.option_value)
        .filter((value) => !nextOptions.has(value));
      if (await customFieldsRepository.countValuesUsingOptions(
        boardId,
        fieldId,
        removedOptions,
        client
      ) > 0) {
        throw new ConflictError('No puedes eliminar opciones que todavía se usan en tarjetas.');
      }
      const updated = await customFieldsRepository.updateDefinition(boardId, fieldId, input, client);
      if (!updated) throw new NotFoundError('Campo personalizado no encontrado.');
      await customFieldsRepository.replaceOptions(boardId, fieldId, input.options, client);
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'custom_field.updated',
        metadata: { field_id: fieldId }
      }, client);
      return customFieldsRepository.findDefinition(boardId, fieldId, client);
    });
  } catch (error) {
    return translateDefinitionConflict(error);
  }
}

async function deleteDefinition(userId, boardId, fieldId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return runTransaction(async (client) => {
    const removed = await customFieldsRepository.deleteDefinition(boardId, fieldId, client);
    if (!removed) throw new NotFoundError('Campo personalizado no encontrado.');
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'custom_field.deleted',
      metadata: { field_id: fieldId }
    }, client);
    return { message: 'Campo personalizado eliminado.' };
  });
}

async function ensureCardExists(boardId, taskId) {
  const card = await customFieldsRepository.findTask(boardId, taskId);
  if (!card) throw new NotFoundError('Tarjeta no encontrada.');
}

async function listCardValues(userId, boardId, taskId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  await ensureCardExists(boardId, taskId);
  return {
    fields: await customFieldsRepository.listCardValues(boardId, taskId),
    can_edit: ['owner', 'admin', 'member'].includes(board.role) && !board.is_archived
  };
}

function validateNumber(value, definition) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`“${definition.name}” debe ser un número válido.`);
  }
  if (definition.min_value !== null && value < definition.min_value) {
    throw new ValidationError(`“${definition.name}” no puede ser menor que ${definition.min_value}.`);
  }
  if (definition.max_value !== null && value > definition.max_value) {
    throw new ValidationError(`“${definition.name}” no puede ser mayor que ${definition.max_value}.`);
  }
  return value;
}

function validateDate(value, definition) {
  const parsed = typeof value === 'string' ? new Date(`${value}T00:00:00Z`) : null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)
      || Number.isNaN(parsed?.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ValidationError(`“${definition.name}” debe ser una fecha válida.`);
  }
  return value;
}

function validateOption(value, definition) {
  const allowed = new Set(definition.options.map((option) => option.option_value));
  if (!allowed.has(value)) {
    throw new ValidationError(`“${definition.name}” contiene una opción no permitida.`);
  }
  return value;
}

function normalizeValue(value, definition) {
  if (value === null) {
    if (definition.is_required) {
      throw new ValidationError(`“${definition.name}” es obligatorio.`);
    }
    return null;
  }
  switch (definition.field_type) {
    case 'text': {
      if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 2000) {
        throw new ValidationError(`“${definition.name}” debe contener entre 1 y 2000 caracteres.`);
      }
      return value.trim();
    }
    case 'number':
      return validateNumber(value, definition);
    case 'date':
      return validateDate(value, definition);
    case 'select':
      return validateOption(value, definition);
    case 'multi_select': {
      if (!Array.isArray(value) || value.length > 100 || new Set(value).size !== value.length) {
        throw new ValidationError(`“${definition.name}” debe tener opciones únicas.`);
      }
      value.forEach((option) => validateOption(option, definition));
      if (definition.is_required && value.length === 0) {
        throw new ValidationError(`“${definition.name}” es obligatorio.`);
      }
      return value;
    }
    case 'currency': {
      if (!value || typeof value !== 'object' || Array.isArray(value)
          || typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency)) {
        throw new ValidationError(`“${definition.name}” debe incluir un importe y una moneda válida.`);
      }
      return { amount: validateNumber(value.amount, definition), currency: value.currency };
    }
    case 'member':
      if (!Number.isInteger(value) || value <= 0) {
        throw new ValidationError(`“${definition.name}” debe hacer referencia a un participante.`);
      }
      return value;
    case 'members':
      if (!Array.isArray(value) || value.length > 100 || new Set(value).size !== value.length
          || value.some((participantId) => !Number.isInteger(participantId) || participantId <= 0)) {
        throw new ValidationError(`“${definition.name}” debe contener participantes únicos.`);
      }
      if (definition.is_required && value.length === 0) {
        throw new ValidationError(`“${definition.name}” es obligatorio.`);
      }
      return value;
    default:
      throw new ValidationError('El tipo de campo personalizado no es compatible.');
  }
}

async function updateCardValues(userId, boardId, taskId, entries) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.WRITE);
  await ensureCardExists(boardId, taskId);
  const fieldIds = entries.map((entry) => entry.field_id);
  const definitions = await customFieldsRepository.findDefinitions(boardId, fieldIds);
  if (definitions.length !== fieldIds.length) {
    throw new ValidationError('Uno de los campos personalizados no pertenece al tablero.');
  }
  const definitionsById = new Map(definitions.map((definition) => [String(definition.id), definition]));
  const normalized = entries.map((entry) => ({
    fieldId: entry.field_id,
    value: normalizeValue(entry.value, definitionsById.get(String(entry.field_id)))
  }));
  const participantIds = normalized.flatMap((entry) => {
    const definition = definitionsById.get(String(entry.fieldId));
    if (entry.value === null) return [];
    if (definition.field_type === 'member') return [entry.value];
    if (definition.field_type === 'members') return entry.value;
    return [];
  });
  const uniqueParticipantIds = [...new Set(participantIds.map(String))];
  const existingParticipants = await projectsRepository.findParticipantIds(boardId, uniqueParticipantIds);
  if (existingParticipants.length !== uniqueParticipantIds.length) {
    throw new ValidationError('Uno de los participantes seleccionados no pertenece al proyecto.');
  }

  return runTransaction(async (client) => {
    for (const entry of normalized) {
      if (entry.value === null) {
        await customFieldsRepository.deleteValue(boardId, taskId, entry.fieldId, client);
      } else {
        await customFieldsRepository.upsertValue(
          boardId,
          taskId,
          entry.fieldId,
          entry.value,
          userId,
          client
        );
      }
    }
    await activitiesRepository.create({
      boardId,
      taskId,
      actorId: userId,
      action: 'card.custom_fields_updated',
      metadata: { field_ids: fieldIds }
    }, client);
    return customFieldsRepository.listCardValues(boardId, taskId, client);
  });
}

module.exports = {
  listDefinitions,
  createDefinition,
  updateDefinition,
  deleteDefinition,
  listCardValues,
  updateCardValues,
  normalizeValue
};
