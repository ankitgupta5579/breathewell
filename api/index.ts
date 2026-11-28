/**
 * Vercel serverless entry point.
 *
 * Builds the Express application from validated environment configuration and
 * exports it as the default handler. Vercel routes every `/api/*` request here
 * (see vercel.json); the static front end is served separately from the CDN.
 */

import { createAppFromEnv } from '../src/server/app.js';

export default createAppFromEnv();
