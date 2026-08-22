const express = require('express');
const cors = require('cors');
const errorHandler = require('./middlewares/error-handler.middleware');

// Initialize express app
const app = express();

const path = require('path');

// Middlewares
app.use(cors());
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
const imagesRoutes = require('./routes/images.routes');

app.use('/api/auth', authRoutes);
app.use('/api/cron', cronRoutes);
app.use('/api/catalogs', catalogsRoutes);
app.use('/api/columns', columnsRoutes);

app.use('/api/tasks', (req, res, next) => {
  console.log('--- REQ to /api/tasks ---');
  next();
}, tasksRoutes);

app.use('/api/images', imagesRoutes);

// Catch-all route to serve the SPA (index.html)
app.use((req, res, next) => {
  console.log(`Catch-all middleware hit for: ${req.method} ${req.path}`);
  if (req.method === 'GET' && !req.path.startsWith('/api/')) {
    const indexPath = path.join(__dirname, '../public/index.html');
    console.log(`Attempting to send file: ${indexPath}`);
    return res.sendFile(indexPath, (err) => {
      if (err) {
        console.error('Error sending file:', err);
        next(err);
      }
    });
  }
  next();
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
