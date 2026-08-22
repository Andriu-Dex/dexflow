const app = require('./src/app');
const config = require('./src/config/env');

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  console.log(`Server running locally on http://localhost:${PORT}`);
});

// Enforce keeping the event loop alive (failsafe for some environments)
server.ref();
setInterval(() => {}, 1000 * 60 * 60); // 1 hour tick
