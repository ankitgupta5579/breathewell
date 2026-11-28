/**
 * Express application factory.
 *
 * Creates and configures the Express app with all middleware and routes.
 * Separated from server startup for testability.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import express, { type Express } from 'express';

import { loadEnvConfig } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { applySecurityMiddleware } from './middleware/security.js';
import { requestTimeout } from './middleware/timeout.js';
import { createAdviceRouter } from './routes/advice.js';
import { aqiRouter } from './routes/aqi.js';
import { geocodingRouter } from './routes/geocoding.js';

/** Configuration for creating the Express app. */
export interface AppConfig {
  readonly geminiApiKey: string;
  readonly geminiModel: string;
  readonly allowedOrigins?: readonly string[];
}

/**
 * Creates a fully configured Express application.
 * @param config - Application configuration with API keys and model name.
 * @returns Configured Express application instance.
 */
export function createApp(config: AppConfig): Express {
  const app = express();

  app.set('trust proxy', 1);

  applySecurityMiddleware(app, { allowedOrigins: config.allowedOrigins });
  app.use('/api', requestTimeout);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/geocoding', geocodingRouter);
  app.use('/api/aqi', aqiRouter);
  app.use(
    '/api/advice',
    createAdviceRouter({
      apiKey: config.geminiApiKey,
      modelName: config.geminiModel,
    }),
  );

  const clientDist = resolve(process.cwd(), 'dist/web');
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
  }

  app.use(errorHandler);

  return app;
}

/**
 * Loads validated environment variables and creates a configured Express application.
 * @returns Configured Express application instance ready for HTTP or serverless handlers.
 */
export function createAppFromEnv(): Express {
  const env = loadEnvConfig();
  return createApp({
    geminiApiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_MODEL,
    allowedOrigins: env.ALLOWED_ORIGINS,
  });
}
