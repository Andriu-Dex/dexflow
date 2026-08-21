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

// Import and use routes (to be implemented)
// const authRoutes = require('./routes/auth.routes');
// app.use('/api/auth', authRoutes);

// Centralized error handler
app.use(errorHandler);

module.exports = app;
