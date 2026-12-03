require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';
const smtpPortValue = process.env.SMTP_PORT?.trim();

const config = {
  env: process.env.NODE_ENV || 'development',
  db: {
    url: process.env.DATABASE_URL,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
  },
  cloudinary: {
    attachmentBudgetBytes: Number(process.env.ATTACHMENT_BUDGET_MIB || 5120) * 1024 * 1024,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  geoapify: {
    apiKey: process.env.GEOAPIFY_API_KEY?.trim(),
  },
  redis: {
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  },
  cron: {
    secret: process.env.CRON_SECRET,
  },
  email: {
    host: process.env.SMTP_HOST?.trim(),
    port: smtpPortValue ? Number(smtpPortValue) : undefined,
    user: process.env.SMTP_USER?.trim(),
    password: process.env.SMTP_PASS?.trim(),
    from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim(),
    appBaseUrl: process.env.APP_BASE_URL?.trim()
      || (isProduction ? undefined : `http://localhost:${process.env.PORT || 3001}`),
  },
  cors: {
    allowedOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  }
};

// Validate critical config
if (!Number.isSafeInteger(config.cloudinary.attachmentBudgetBytes) || config.cloudinary.attachmentBudgetBytes < 1) {
  throw new Error('ATTACHMENT_BUDGET_MIB must specify a positive storage budget');
}
if (!config.db.url) {
  throw new Error('DATABASE_URL is missing');
}

if (!config.jwt.secret) {
  throw new Error('JWT_SECRET is missing');
}

if (Boolean(config.redis.url) !== Boolean(config.redis.token)) {
  throw new Error('Both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required together');
}

if (isProduction && (!config.redis.url || !config.redis.token)) {
  throw new Error('Upstash Redis configuration is required in production');
}

if (isProduction && !config.cron.secret) {
  throw new Error('CRON_SECRET is required in production');
}

const smtpConfiguration = [
  config.email.host,
  smtpPortValue,
  config.email.user,
  config.email.password
];

if (smtpConfiguration.some(Boolean) && !smtpConfiguration.every(Boolean)) {
  throw new Error('SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS are required together');
}

if (smtpPortValue && (!Number.isInteger(config.email.port) || config.email.port < 1 || config.email.port > 65535)) {
  throw new Error('SMTP_PORT must be an integer between 1 and 65535');
}

if (/&#x[0-9a-f]+;|&nbsp;/i.test(config.email.user || '') || /&#x[0-9a-f]+;|&nbsp;/i.test(config.email.password || '')) {
  throw new Error('SMTP credentials contain an HTML entity; use the original value');
}

if (config.email.appBaseUrl) {
  const appBaseUrl = new URL(config.email.appBaseUrl);
  if (!['http:', 'https:'].includes(appBaseUrl.protocol)) {
    throw new Error('APP_BASE_URL must use HTTP or HTTPS');
  }
  if (isProduction && appBaseUrl.protocol !== 'https:') {
    throw new Error('APP_BASE_URL must use HTTPS in production');
  }
}

if (isProduction && (!smtpConfiguration.every(Boolean) || !process.env.APP_BASE_URL?.trim())) {
  throw new Error('SMTP configuration and APP_BASE_URL are required in production');
}

module.exports = config;
