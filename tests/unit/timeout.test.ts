/**
 * Unit tests for requestTimeout middleware.
 *
 * Tests the 408 timeout path using fake timers and the headersSent guard.
 */

import { REQUEST_TIMEOUT_MS } from '@shared/constants.js';
import express from 'express';
import supertest from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { requestTimeout } from '../../src/server/middleware/timeout.js';

describe('requestTimeout middleware', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('calls next() immediately and clears timer when response finishes', async () => {
    const app = express();
    app.use(requestTimeout);
    app.get('/fast', (_req, res) => {
      res.json({ ok: true });
    });

    const res = await supertest(app).get('/fast');
    expect(res.status).toBe(200);

    vi.advanceTimersByTime(REQUEST_TIMEOUT_MS + 100);
  });

  it('returns 408 when request exceeds timeout and headers are not yet sent', async () => {
    const app = express();
    app.use(requestTimeout);
    app.get('/hang', () => {
      vi.advanceTimersByTime(REQUEST_TIMEOUT_MS + 10);
    });

    const res = await supertest(app).get('/hang');

    expect(res.status).toBe(408);
    expect(res.body).toEqual({
      success: false,
      error: 'Request timed out.',
      code: 'REQUEST_TIMEOUT',
    });
  });

  it('does not send 408 when headers have already been sent before timeout', async () => {
    const app = express();
    app.use(requestTimeout);
    app.get('/stream', (_req, res) => {
      res.status(200).flushHeaders();
      vi.advanceTimersByTime(REQUEST_TIMEOUT_MS + 10);
      res.end('ok');
    });

    const res = await supertest(app).get('/stream');
    expect(res.status).toBe(200);
    expect(res.text).toBe('ok');
  });

  it('clears timeout timer when connection closes early before finish', async () => {
    const app = express();
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    app.use(requestTimeout);
    app.get('/close', (_req, res) => {
      res.emit('close');
      res.status(204).end();
    });

    const res = await supertest(app).get('/close');
    expect(res.status).toBe(204);
    expect(clearSpy).toHaveBeenCalled();
  });
});
