/**
 * API tests for the geocoding endpoint.
 *
 * Tests GET /api/geocoding/search with mocked Open-Meteo API.
 */

import { geocodingApiResponseSchema } from '@shared/schemas.js';
import type { GeocodingResult } from '@shared/types.js';
import supertest from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApp } from '../../src/server/app.js';

const mockSearchCities = vi.fn<(query: string) => Promise<GeocodingResult[]>>();

vi.mock('../../src/server/services/geocoding.service.js', () => ({
  searchCities: (query: string) => mockSearchCities(query),
}));

const errorEnvelopeSchema = z.object({ success: z.literal(false), error: z.string().optional() });
const app = createApp({ geminiApiKey: 'test-key', geminiModel: 'test-model' });
const request = supertest(app);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockSearchCities.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/geocoding/search', () => {
  it('should return geocoding results for a valid query', async () => {
    mockSearchCities.mockResolvedValue([
      {
        id: 1,
        name: 'Delhi',
        admin1: 'Delhi',
        country: 'India',
        countryCode: 'IN',
        latitude: 28.6139,
        longitude: 77.209,
      },
    ]);

    const res = await request.get('/api/geocoding/search?q=Delhi');
    const body = geocodingApiResponseSchema.parse(res.body);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(res.headers['cache-control']).toBe(
      'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    );
    expect(body.data).toHaveLength(1);
    expect(body.data?.[0]?.name).toBe('Delhi');
  });

  it.each([
    ['missing query', '/api/geocoding/search'],
    ['empty query', '/api/geocoding/search?q='],
    ['query exceeding max length', `/api/geocoding/search?q=${'a'.repeat(101)}`],
  ])('should return 400 for %s', async (_label, url) => {
    const res = await request.get(url);
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
  });

  it('should return empty array when no results found', async () => {
    mockSearchCities.mockResolvedValue([]);

    const res = await request.get('/api/geocoding/search?q=ZZZZZZZ');
    const body = geocodingApiResponseSchema.parse(res.body);

    expect(res.status).toBe(200);
    expect(body.data).toHaveLength(0);
  });

  it('should return 500 when external API fails', async () => {
    mockSearchCities.mockRejectedValue(new Error('API unavailable'));

    const res = await request.get('/api/geocoding/search?q=Delhi');
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
  });
});
