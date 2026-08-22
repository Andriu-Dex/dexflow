const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { UnauthorizedError } = require('../errors/AppError');
const userRepository = require('../repositories/users.repository');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Formato de token inválido o ausente');
    }

    const token = authHeader.split(' ')[1];
    console.log('--- AUTHENTICATING TOKEN ---', token.substring(0, 15) + '...');

    // Check if token is in blacklist
    const isRevoked = await userRepository.isTokenRevoked(token);
    if (isRevoked) {
      throw new UnauthorizedError('El token ha sido revocado. Inicia sesión nuevamente.');
    }

    // Verify token signature and expiration
    const decoded = jwt.verify(token, config.jwt.secret);
    
    // Attach user payload to request
    req.user = decoded;
    req.token = token; // Keep the token in case we need to revoke it later in the same request

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      next(new UnauthorizedError('El token ha expirado.'));
    } else if (error.name === 'JsonWebTokenError') {
      next(new UnauthorizedError('Firma de token inválida.'));
    } else {
      console.error('--- AUTHENTICATING UNEXPECTED ERROR ---', error);
      next(error);
    }
  }
}

module.exports = authenticate;
