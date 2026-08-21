const { AppError } = require('../errors/AppError');

function errorHandler(err, req, res, next) {
  // If it's a known operational error
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message
      }
    });
  }

  // Handle specific library errors (like Zod)
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input data',
        details: err.errors // Provide specific validation issues
      }
    });
  }

  // Log unexpected internal errors
  console.error('Unhandled Error:', err);

  // Generic 500 response for unknown errors to prevent leaking details
  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred'
    }
  });
}

module.exports = errorHandler;
