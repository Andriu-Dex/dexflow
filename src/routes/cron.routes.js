const { Router } = require('express');
const cronController = require('../controllers/cron.controller');

const router = Router();

// Endpoint for Vercel Cron
// Note: We use GET because Vercel Cron executes GET requests by default
router.get('/cleanup', cronController.cleanup);

module.exports = router;
