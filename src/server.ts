import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db/database.js';
import { createAuthService } from './services/authService.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);
const app = createApp({
  pool,
  auth: createAuthService({ jwtSecret: config.jwtSecret, jwtExpiresIn: config.jwtExpiresIn }),
  corsOrigins: config.corsOrigins,
});

const server = app.listen(config.port, () => {
  console.log(`Movie API listening on http://localhost:${config.port}/api`);
});

function shutdown() {
  server.close(() => void pool.end());
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
