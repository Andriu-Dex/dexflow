const crypto = require('crypto');
const pool = require('../config/database');
const config = require('../config/env');
const activitiesRepository = require('../repositories/activities.repository');
const locationsRepository = require('../repositories/locations.repository');
const tasksRepository = require('../repositories/tasks.repository');
const boardAccessService = require('./board-access.service');
const geocodingAdapter = require('../integrations/geocoding.adapter');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../errors/AppError');

const SELECTION_LIFETIME_MS = 10 * 60 * 1000;

function locationNotFound() {
  return new NotFoundError('Tarjeta no encontrada o no tienes acceso.');
}

function signSelection(selection, context) {
  const payload = Buffer.from(JSON.stringify({
    ...selection,
    user_id: context.userId,
    board_id: context.boardId,
    task_id: context.taskId,
    expires_at: Date.now() + SELECTION_LIFETIME_MS
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', config.jwt.secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifySelection(token, context) {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) throw new ValidationError('La selección de ubicación no es válida.');
  const expected = crypto.createHmac('sha256', config.jwt.secret).update(payload).digest('base64url');
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length
    || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    throw new ValidationError('La selección de ubicación no es válida.');
  }
  let selection;
  try {
    selection = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new ValidationError('La selección de ubicación no es válida.');
  }
  if (
    selection.expires_at < Date.now()
    || selection.user_id !== context.userId
    || selection.board_id !== context.boardId
    || selection.task_id !== context.taskId
  ) {
    throw new ValidationError('La selección de ubicación expiró o pertenece a otra tarjeta.');
  }
  return selection;
}

async function runInTransaction(operation) {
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

async function searchLocations(userId, boardId, taskId, query) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  const task = await tasksRepository.findById(userId, taskId, boardId);
  if (!task) throw locationNotFound();
  if (!geocodingAdapter.isConfigured()) {
    return { items: [], provider_available: false };
  }
  try {
    const locations = await geocodingAdapter.searchAddresses(query);
    return {
      provider_available: true,
      items: locations.map((location) => ({
        ...location,
        selection_token: signSelection(location, { userId, boardId, taskId })
      }))
    };
  } catch (error) {
    logger.warn('Geocoding provider unavailable', { errorName: error.name });
    return { items: [], provider_available: false };
  }
}

async function updateLocation(userId, boardId, taskId, data) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  let location = {
    address_text: null,
    location_name: null,
    place_id: null,
    latitude: null,
    longitude: null
  };
  if (data.address_text !== null) {
    if (data.selection_token) {
      const selection = verifySelection(data.selection_token, { userId, boardId, taskId });
      if (selection.address_text !== data.address_text) {
        throw new ValidationError('La dirección cambió después de seleccionarla. Elige el resultado nuevamente.');
      }
      location = {
        address_text: selection.address_text,
        location_name: selection.location_name,
        place_id: selection.place_id,
        latitude: selection.latitude,
        longitude: selection.longitude
      };
    } else {
      location.address_text = data.address_text;
    }
  }

  return runInTransaction(async (client) => {
    const updated = await locationsRepository.updateTaskLocation(boardId, taskId, location, client);
    if (!updated) throw locationNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: data.address_text === null ? 'card.location_removed' : 'card.location_changed',
      metadata: {
        task_id: taskId,
        has_coordinates: location.latitude !== null
      }
    }, client);
    return {
      ...updated,
      latitude: updated.latitude === null ? null : Number(updated.latitude),
      longitude: updated.longitude === null ? null : Number(updated.longitude)
    };
  });
}

module.exports = {
  searchLocations,
  updateLocation,
  signSelection,
  verifySelection
};
