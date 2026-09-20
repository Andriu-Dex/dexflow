const { AppError } = require('../errors/AppError');
const logger = require('../utils/logger');

function errorHandler(err, req, res, next) {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'El archivo supera el tamaño máximo permitido.'
      }
    });
  }

  // If it's a known operational error
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.helpTopic ? { help_topic: err.helpTopic } : {})
      }
    });
  }

  // Handle specific library errors (like Zod)
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no son válidos.',
        details: err.issues
      }
    });
  }

  // Log unexpected internal errors
  logger.error('Unhandled request error', err, {
    method: req.method,
    path: req.path
  });

  // Generic 500 response for unknown errors to prevent leaking details
  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error inesperado.'
    }
  });
}

module.exports = errorHandler;
