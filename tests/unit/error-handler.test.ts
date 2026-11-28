/**
 * Unit tests for errorHandler and route-helpers headersSent guards.
 */

import express from 'express';
import supertest from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorHandler } from '../../src/server/middleware/error-handler.js';
import { sendApiSuccess } from '../../src/server/routes/route-helpers.js';

describe('Response headersSent guards', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('delegates to next(err) when headers are already sent in errorHandler', async () => {
    const app = express();
    const delegatedErrors: Error[] = [];

    app.get('/late-error', (_req, res, next) => {
      res.status(200).json({ ok: true });
      next(new Error('late failure'));
    });

    app.use(errorHandler);
    app.use(
      (err: Error, _req: express.Request, _res: express.Response, _next: express.NextFunction) => {
        delegatedErrors.push(err);
      },
    );

    const res = await supertest(app).get('/late-error');

    expect(res.status).toBe(200);
    expect(delegatedErrors).toHaveLength(1);
    expect(delegatedErrors[0]?.message).toBe('late failure');
  });

  it('skips res.json in sendApiSuccess when headers are already sent', async () => {
    const app = express();
    app.get('/already-sent', (_req, res) => {
      res.status(200).json({ initial: true });
      sendApiSuccess(res, { ignored: true });
    });

    const res = await supertest(app).get('/already-sent');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ initial: true });
  });

  it('sanitizes unrecognized Express status errors safely', async () => {
    const app = express();
    app.get('/status-err', () => {
      throw Object.assign(new Error('internal parser token'), { status: 422 });
    });
    app.use(errorHandler);

    const res = await supertest(app).get('/status-err');

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      success: false,
      error: 'Request error.',
      code: 'REQUEST_ERROR',
    });
  });
});
