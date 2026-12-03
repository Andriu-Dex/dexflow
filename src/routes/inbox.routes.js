const { Router } = require('express');
const { z } = require('zod');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const inbox = require('../controllers/inbox.controller');
const router = Router();
router.use(authenticate);
router.put('/read', inbox.markAllRead);
router.get('/', validate(z.object({ query: z.object({
  status: z.enum(['all', 'unread']).default('unread'),
  offset: z.coerce.number().int().min(0).max(2147483647).default(0)
}) })), inbox.list);
router.put('/:kind/:id/read', validate(z.object({ params: z.object({
  kind: z.enum(['assignment','mention']),
  id: z.string().regex(/^[1-9]\d{0,17}$/)
}) })), inbox.markRead);
module.exports = router;
