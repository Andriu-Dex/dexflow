const authService = require('../services/auth.service');

async function register(req, res, next) {
  try {
    const { user, token } = await authService.register(req.body);
    return res.status(201).json({ data: { user, token } });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { user, token } = await authService.login(req.body);
    return res.status(200).json({ data: { user, token } });
  } catch (error) {
    next(error);
  }
}

async function googleLogin(req, res, next) {
  try {
    const { user, token } = await authService.googleLogin(req.body);
    return res.status(200).json({ data: { user, token } });
  } catch (error) {
    next(error);
  }
}

async function forgotPassword(req, res, next) {
  try {
    await authService.forgotPassword(req.body);
    // Respond successfully regardless of existence
    return res.status(200).json({ 
      data: { message: 'Si existe una cuenta asociada, recibirás instrucciones para continuar.' } 
    });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword(req.body);
    return res.status(200).json({ 
      data: { message: 'Contraseña actualizada correctamente.' } 
    });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout(req.token);
    return res.status(200).json({ data: { message: 'Sesión cerrada correctamente.' } });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  googleLogin,
  forgotPassword,
  resetPassword,
  logout
};
