const express = require('express');
const cors = require('cors');
const errorHandler = require('./middlewares/error-handler.middleware');

// Initialize express app
const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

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
const imagesRoutes = require('./routes/images.routes');

app.use('/api/auth', authRoutes);
app.use('/api/cron', cronRoutes);
app.use('/api/catalogs', catalogsRoutes);
app.use('/api/columns', columnsRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/images', imagesRoutes);

// Centralized error handler
app.use(errorHandler);

module.exports = app;
