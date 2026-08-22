const { Router } = require('express');
const authController = require('../controllers/auth.controller');
const validate = require('../middlewares/validate.middleware');
const rateLimit = require('../middlewares/rate-limit.middleware');
const authenticate = require('../middlewares/authenticate.middleware');
const schemas = require('../validators/auth.schemas');

const router = Router();

// Public routes with specific rate limits
router.post(
  '/register',
  rateLimit('register', 5, 60 * 60), // 5 reqs per hour per IP
  validate(schemas.registerSchema),
  authController.register
);

router.post(
  '/login',
  rateLimit('login', 10, 15 * 60), // 10 reqs per 15 minutes
  validate(schemas.loginSchema),
  authController.login
);

router.post(
  '/google',
  rateLimit('google', 10, 15 * 60),
  validate(schemas.googleLoginSchema),
  authController.googleLogin
);

router.post(
  '/forgot-password',
  rateLimit('forgot-password', 3, 60 * 60), // 3 reqs per hour
  validate(schemas.forgotPasswordSchema),
  authController.forgotPassword
);

router.post(
  '/reset-password',
  rateLimit('reset-password', 5, 15 * 60),
  validate(schemas.resetPasswordSchema),
  authController.resetPassword
);

// Protected routes
router.post(
  '/logout',
  authenticate,
  authController.logout
);

module.exports = router;
