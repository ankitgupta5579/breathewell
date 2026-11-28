/**
 * API tests for the AQI endpoint.
 *
 * Tests GET /api/aqi with mocked Open-Meteo Air Quality API.
 */

import { aqiApiResponseSchema } from '@shared/schemas.js';
import type { AqiData } from '@shared/types.js';
import supertest from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApp } from '../../src/server/app.js';

const mockFetchAqiData = vi.fn<(lat: number, lon: number) => Promise<AqiData>>();

vi.mock('../../src/server/services/aqi.service.js', () => ({
  fetchAqiData: (lat: number, lon: number) => mockFetchAqiData(lat, lon),
}));

const errorEnvelopeSchema = z.object({ success: z.literal(false), error: z.string().optional() });
const app = createApp({ geminiApiKey: 'test-key', geminiModel: 'test-model' });
const request = supertest(app);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockFetchAqiData.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/aqi', () => {
  it('should return AQI data for valid coordinates', async () => {
    mockFetchAqiData.mockResolvedValue({
      aqi: 85,
      category: 'Moderate',
      pollutants: [{ name: 'pm2_5', displayName: 'PM2.5', value: 30, unit: 'µg/m³' }],
      dominantPollutant: 'pm2_5',
      timestamp: '2026-01-15T10:00:00Z',
    });

    const res = await request.get('/api/aqi?lat=28.6&lon=77.2');
    const body = aqiApiResponseSchema.parse(res.body);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(res.headers['cache-control']).toBe(
      'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
    );
    expect(body.data?.aqi).toBe(85);
    expect(body.data?.category).toBe('Moderate');
  });

  it.each([
    ['missing coordinates', '/api/aqi'],
    ['invalid latitude', '/api/aqi?lat=100&lon=77.2'],
    ['invalid longitude', '/api/aqi?lat=28.6&lon=200'],
  ])('should return 400 for %s', async (_label, url) => {
    const res = await request.get(url);
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
  });

  it('should accept boundary coordinates', async () => {
    mockFetchAqiData.mockResolvedValue({
      aqi: 50,
      category: 'Good',
      pollutants: [],
      dominantPollutant: 'pm2_5',
      timestamp: '2026-01-15T10:00:00Z',
    });

    const res = await request.get('/api/aqi?lat=-90&lon=-180');
    const body = aqiApiResponseSchema.parse(res.body);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
  });

  it('should return 500 when external API fails', async () => {
    mockFetchAqiData.mockRejectedValue(new Error('API unavailable'));

    const res = await request.get('/api/aqi?lat=28.6&lon=77.2');
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
  });
});
