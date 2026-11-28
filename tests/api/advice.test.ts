/**
 * API tests for the advice endpoint.
 *
 * Tests POST /api/advice with mocked AQI and Gemini services.
 */

import { adviceApiResponseSchema } from '@shared/schemas.js';
import type { AqiData, PersonalizedAdvice } from '@shared/types.js';
import supertest from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApp } from '../../src/server/app.js';

const mockFetchAqiData = vi.fn<(lat: number, lon: number) => Promise<AqiData>>();
const mockPersonalizeAdvice = vi.fn<(options: unknown) => Promise<PersonalizedAdvice>>();

vi.mock('../../src/server/services/aqi.service.js', () => ({
  fetchAqiData: (lat: number, lon: number) => mockFetchAqiData(lat, lon),
}));

vi.mock('../../src/server/services/gemini.service.js', () => ({
  personalizeAdvice: (options: unknown) => mockPersonalizeAdvice(options),
}));

const errorEnvelopeSchema = z.object({ success: z.literal(false), error: z.string().optional() });
const app = createApp({ geminiApiKey: 'test-key', geminiModel: 'test-model' });
const request = supertest(app);

const validBody = {
  latitude: 28.6139,
  longitude: 77.209,
  context: {
    childAgeGroup: 'toddler',
    healthConditions: ['none'],
    homeType: 'apartment',
    commuteMode: 'car',
    activityLevel: 'moderate',
    heatingSource: 'gas',
  },
};

const mockAqiData: AqiData = {
  aqi: 85,
  category: 'Moderate',
  pollutants: [{ name: 'pm2_5', displayName: 'PM2.5', value: 30, unit: 'µg/m³' }],
  dominantPollutant: 'pm2_5',
  timestamp: '2026-01-15T10:00:00Z',
};

const mockAdviceResponse: PersonalizedAdvice = {
  riskLevel: 'moderate',
  riskSummary: 'Air quality is moderate.',
  actions: [
    {
      category: 'morning-routine',
      title: 'Check AQI',
      description: 'Check AQI before opening windows.',
      impact: 'Prevents pollutants from entering.',
      benefit: 'High',
      icon: 'sun',
    },
  ],
  isBasicMode: false,
  personalization: 'ai',
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  mockFetchAqiData.mockReset();
  mockPersonalizeAdvice.mockReset();
  mockFetchAqiData.mockResolvedValue(mockAqiData);
  mockPersonalizeAdvice.mockResolvedValue(mockAdviceResponse);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/advice - Valid requests & fallback', () => {
  it('should return personalized advice for valid input', async () => {
    const res = await request.post('/api/advice').send(validBody);
    const body = adviceApiResponseSchema.parse(res.body);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body.success).toBe(true);
    expect(body.data?.riskLevel).toBe('moderate');
    expect(body.data?.actions).toHaveLength(1);
  });

  it('should handle Gemini failure and still return advice with basic personalization flag', async () => {
    mockPersonalizeAdvice.mockResolvedValue({
      ...mockAdviceResponse,
      isBasicMode: true,
      personalization: 'basic',
    });

    const res = await request.post('/api/advice').send(validBody);
    const body = adviceApiResponseSchema.parse(res.body);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body.success).toBe(true);
    expect(body.data?.isBasicMode).toBe(true);
    expect(body.data?.personalization).toBe('basic');
  });
});

describe('POST /api/advice - Validation & failures', () => {
  it.each([
    ['missing context', { latitude: 28.6, longitude: 77.2 }],
    ['invalid coordinates', { ...validBody, latitude: 999 }],
    [
      'invalid child age group',
      { ...validBody, context: { ...validBody.context, childAgeGroup: 'teenager' } },
    ],
    [
      'empty health conditions',
      { ...validBody, context: { ...validBody.context, healthConditions: [] } },
    ],
  ])('should return 400 for %s', async (_label, payload) => {
    const res = await request.post('/api/advice').send(payload);
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
  });

  it('should handle AQI service failure gracefully', async () => {
    mockFetchAqiData.mockRejectedValue(new Error('AQI API down'));

    const res = await request.post('/api/advice').send(validBody);
    const body = errorEnvelopeSchema.parse(res.body);

    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
  });

  it('should reject request body exceeding size limit', async () => {
    const largeBody = { ...validBody, extra: 'x'.repeat(20_000) };
    const res = await request.post('/api/advice').send(largeBody);
    expect(res.status).toBe(413);
  });
});
