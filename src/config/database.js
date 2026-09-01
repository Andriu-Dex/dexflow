const { Pool } = require('pg');
const config = require('./env');
const logger = require('../utils/logger');

const pool = new Pool({
  connectionString: config.db.url,
  // ssl: { rejectUnauthorized: false } // Required for Neon in production
});

// Test connection
pool.on('error', (err) => {
  logger.error('Unexpected database connection error', err);
});

module.exports = pool;
