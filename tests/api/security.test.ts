/**
 * Security middleware integration tests.
 */

import type { GeocodingResult } from '@shared/types.js';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApp } from '../../src/server/app.js';
import { isAllowedOrigin } from '../../src/server/middleware/security.js';

const mockSearchCities = vi.fn<(query: string) => Promise<GeocodingResult[]>>();

vi.mock('../../src/server/services/geocoding.service.js', () => ({
  searchCities: (query: string) => mockSearchCities(query),
}));

const errorEnvelopeSchema = z.object({ success: z.literal(false), error: z.string() });
const app = createApp({ geminiApiKey: 'test-key', geminiModel: 'test-model' });

function setupSearchMock(): void {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  mockSearchCities.mockReset();
  mockSearchCities.mockResolvedValue([
    {
      id: 1,
      name: 'London',
      country: 'United Kingdom',
      countryCode: 'GB',
      latitude: 51.5074,
      longitude: -0.1278,
    },
  ]);
}

describe('Security Middleware - CORS allowlist', () => {
  beforeEach(setupSearchMock);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should allow requests from allowed origins (localhost:5173)', async () => {
    const res = await request(app)
      .get('/api/geocoding/search?q=London')
      .set('Origin', 'http://localhost:5173');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('should not allow untrusted origins not in the allowlist', async () => {
    const res = await request(app)
      .get('/api/geocoding/search?q=London')
      .set('Origin', 'https://evil.example');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('should allow custom origins injected via app configuration', async () => {
    const customApp = createApp({
      geminiApiKey: 'test-key',
      geminiModel: 'test-model',
      allowedOrigins: ['https://breathewell.example.com'],
    });

    const customRes = await request(customApp)
      .get('/api/geocoding/search?q=London')
      .set('Origin', 'https://breathewell.example.com');

    expect(customRes.headers['access-control-allow-origin']).toBe(
      'https://breathewell.example.com',
    );

    const originalAppRes = await request(app)
      .get('/api/geocoding/search?q=London')
      .set('Origin', 'https://breathewell.example.com');

    expect(originalAppRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('blocks localhost origins by default in production mode unless explicitly allowed', () => {
    expect(isAllowedOrigin('http://localhost:5173', [], true)).toBe(false);
    expect(
      isAllowedOrigin(
        'https://breathewell-assistant.vercel.app',
        ['https://breathewell-assistant.vercel.app'],
        true,
      ),
    ).toBe(true);
    expect(isAllowedOrigin('http://localhost:5173', [], false)).toBe(true);
  });
});

describe('Security Middleware - Headers & Payload Sanitization', () => {
  beforeEach(setupSearchMock);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should enforce strict Content-Security-Policy without unsafe-inline', async () => {
    const res = await request(app).get('/api/geocoding/search?q=London');
    const csp = z.string().parse(res.headers['content-security-policy']);

    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("img-src 'self' data:");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("script-src 'unsafe-inline'");
  });

  it('should return safe generic error message on malformed JSON without leaking parser internals', async () => {
    const res = await request(app)
      .post('/api/advice')
      .set('Content-Type', 'application/json')
      .send('{"bad": json}');
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toBe('Invalid request payload.');
  });

  it('should return safe generic error message when payload exceeds size limit', async () => {
    const res = await request(app)
      .post('/api/advice')
      .set('Content-Type', 'application/json')
      .send({ data: 'x'.repeat(20_000) });
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(413);
    expect(body.success).toBe(false);
    expect(body.error).toBe('Request payload too large.');
  });

  it('enforces X-Frame-Options DENY, Permissions-Policy, and HSTS preload headers', async () => {
    const res = await request(app).get('/api/geocoding/search?q=London');

    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=(self)');
    expect(res.headers['strict-transport-security']).toContain('preload');
  });
});
