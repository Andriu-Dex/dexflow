require('dotenv').config();

const config = {
  db: {
    url: process.env.DATABASE_URL,
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'fallback-secret-for-dev-only',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  redis: {
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  },
  cron: {
    secret: process.env.CRON_SECRET,
  }
};

// Validate critical config
if (!config.db.url) {
  throw new Error('DATABASE_URL is missing');
}

module.exports = config;
