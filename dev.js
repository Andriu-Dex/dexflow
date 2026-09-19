const app = require('./src/app');
const config = require('./src/config/env');
const logger = require('./src/utils/logger');

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  logger.info('Local server started', { port: Number(PORT) });
  console.log(`\nDexFlow disponible en: http://localhost:${PORT}\n`);
});

// Enforce keeping the event loop alive (failsafe for some environments)
server.ref();
setInterval(() => {}, 1000 * 60 * 60); // 1 hour tick
