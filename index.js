import 'dotenv/config';
import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `CASHGEN démarré sur le port ${config.port} (${config.isProd ? 'production' : 'développement'})`,
  );
});

const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
