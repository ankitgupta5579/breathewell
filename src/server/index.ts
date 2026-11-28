/**
 * Server entry point.
 *
 * Loads environment configuration, starts the HTTP server, and registers
 * graceful shutdown handlers for SIGTERM/SIGINT.
 */

import { createAppFromEnv } from './app.js';
import { loadEnvConfig } from './config/env.js';
import { createLogger } from './services/logger.js';

const logger = createLogger('server');

/**
 * Starts the HTTP server with error and signal lifecycle handlers.
 */
function start(): void {
  const env = loadEnvConfig();
  const app = createAppFromEnv();

  const server = app.listen(env.PORT, () => {
    logger.info(`Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
  });

  server.on('error', (error: Error) => {
    logger.error('HTTP server failed:', error.message);
    process.exitCode = 1;
  });

  const shutdown = (signal: string): void => {
    logger.info(`Received ${signal}, shutting down HTTP server`);
    server.close(() => {
      logger.info('HTTP server closed cleanly');
    });
  };

  process.once('SIGTERM', () => {
    shutdown('SIGTERM');
  });
  process.once('SIGINT', () => {
    shutdown('SIGINT');
  });
}

start();
