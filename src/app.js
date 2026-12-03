const express = require('express');
const cors = require('cors');
const errorHandler = require('./middlewares/error-handler.middleware');
const config = require('./config/env');
const logger = require('./utils/logger');

// Initialize express app
const app = express();

const path = require('path');

// Middlewares
app.use(cors({ origin: config.cors.allowedOrigins }));
app.use('/api/boards/import', express.text({
  type: ['application/json', 'text/json'],
  limit: '4mb'
}));
app.use('/api/widget', express.json({ limit: '2mb' }));
app.use(express.json());

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, '../public')));

// Basic health check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Import and use routes
const authRoutes = require('./routes/auth.routes');
const cronRoutes = require('./routes/cron.routes');
const catalogsRoutes = require('./routes/catalogs.routes');
const columnsRoutes = require('./routes/columns.routes');
const tasksRoutes = require('./routes/tasks.routes');
const checklistsRoutes = require('./routes/checklists.routes');
const commentsRoutes = require('./routes/comments.routes');
const attachmentsRoutes = require('./routes/attachments.routes');
const imagesRoutes = require('./routes/images.routes');
const boardsRoutes = require('./routes/boards.routes');
const settingsRoutes = require('./routes/settings.routes');
const invitationsRoutes = require('./routes/invitations.routes');
const membersRoutes = require('./routes/members.routes');
const projectsRoutes = require('./routes/projects.routes');
const customFieldsRoutes = require('./routes/custom-fields.routes');
const projectPlanningRoutes = require('./routes/project-planning.routes');
const projectResourcesRoutes = require('./routes/project-resources.routes');
const projectToolsRoutes = require('./routes/project-tools.routes');
const authenticate = require('./middlewares/authenticate.middleware');
const validate = require('./middlewares/validate.middleware');
const rateLimit = require('./middlewares/rate-limit.middleware');
const invitationsController = require('./controllers/invitations.controller');
const invitationSchemas = require('./validators/invitation.schemas');

app.use('/api/auth', authRoutes);
app.use('/api/me/inbox', require('./routes/inbox.routes'));
app.get('/api/me/tasks', authenticate, validate(require('./validators/task.schemas').personalTasksSchema),
  require('./controllers/tasks.controller').getPersonalTasks);
app.use('/api/widget', require('./routes/widget.routes'));
app.use('/api/cron', cronRoutes);
app.use('/api/boards/:boardId/catalogs', catalogsRoutes);
app.use('/api/boards/:boardId/columns', columnsRoutes);
app.use('/api/boards/:boardId/tasks/:taskId/checklists', checklistsRoutes);
app.use('/api/boards/:boardId/tasks/:taskId/attachments', attachmentsRoutes);
app.use('/api/boards/:boardId/tasks/:taskId', commentsRoutes);
app.use('/api/boards/:boardId/tasks', tasksRoutes);
app.use('/api/boards/:boardId/settings', settingsRoutes);
app.use('/api/boards/:boardId/invitations', invitationsRoutes);
app.use('/api/boards/:boardId/members', membersRoutes);
app.use('/api/boards/:boardId/project', projectsRoutes);
app.use('/api/boards/:boardId/custom-fields', customFieldsRoutes);
app.use('/api/boards/:boardId/sprints', projectPlanningRoutes);
app.use('/api/boards/:boardId/resources', projectResourcesRoutes);
app.use('/api/boards/:boardId/project-tools', projectToolsRoutes);

app.post(
  '/api/invitations/accept',
  rateLimit('invitation-accept', 10, 15 * 60),
  authenticate,
  validate(invitationSchemas.acceptInvitationSchema),
  invitationsController.acceptInvitation
);

app.use('/api/images', imagesRoutes);
app.use('/api/boards', boardsRoutes);

// Catch-all route to serve the SPA (index.html)
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/')) {
    const indexPath = path.join(__dirname, '../public/index.html');
    return res.sendFile(indexPath, (err) => {
      if (err) {
        logger.error('Failed to send the application entry file', err);
        next(err);
      }
    });
  }
  next();
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
