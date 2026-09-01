const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { UnauthorizedError } = require('../errors/AppError');
const userRepository = require('../repositories/users.repository');
const logger = require('../utils/logger');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Formato de token inválido o ausente');
    }

    const token = authHeader.split(' ')[1];
    // Verify token signature and expiration
    const decoded = jwt.verify(token, config.jwt.secret);

    const isRevoked = await userRepository.isTokenRevoked(token);
    if (isRevoked) {
      throw new UnauthorizedError('El token ha sido revocado. Inicia sesión nuevamente.');
    }
    
    // Attach user payload to request
    req.user = decoded;
    req.token = token; // Keep the token in case we need to revoke it later in the same request

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      next(new UnauthorizedError('El token ha expirado.'));
    } else if (error.name === 'JsonWebTokenError') {
      next(new UnauthorizedError('Firma de token inválida.'));
    } else if (error instanceof UnauthorizedError) {
      next(error);
    } else {
      logger.error('Unexpected authentication error', error);
      next(error);
    }
  }
}

module.exports = authenticate;
