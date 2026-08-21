const { Pool } = require('pg');
const config = require('./env');

const pool = new Pool({
  connectionString: config.db.url,
  // ssl: { rejectUnauthorized: false } // Required for Neon in production
});

// Test connection
pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

module.exports = pool;
