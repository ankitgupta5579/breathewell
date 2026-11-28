/**
 * Unit tests for response schemas, upstream Open-Meteo schemas, enum schemas,
 * and typed application error classes.
 */

import { ApiClientError, AppError, UpstreamApiError, ValidationError } from '@shared/errors.js';
import {
  ACTION_ICON_KEYS,
  actionIconKeySchema,
  activityLevelSchema,
  adviceApiResponseSchema,
  adviceCategorySchema,
  aqiApiResponseSchema,
  aqiCategorySchema,
  childAgeGroupSchema,
  commuteModeSchema,
  createApiResponseSchema,
  geocodingApiResponseSchema,
  geocodingResultSchema,
  geminiResponseSchema,
  healthConditionSchema,
  heatingSourceSchema,
  homeTypeSchema,
  latitudeSchema,
  longitudeSchema,
  openMeteoAqiCurrentSchema,
  openMeteoAqiResponseSchema,
  openMeteoGeoResponseSchema,
  openMeteoGeoResultSchema,
  personalizedActionSchema,
  pollutantReadingSchema,
  riskLevelSchema,
} from '@shared/schemas.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const VALID_GEMINI_ACTION = {
  category: 'morning-routine',
  title: 'Open windows carefully',
  description: 'Open windows early in the morning.',
  impact: 'Improves ventilation.',
  benefit: 'Moderate',
  icon: 'sun',
} as const;

describe('geminiResponseSchema', () => {
  const validResponse = {
    riskLevel: 'moderate',
    riskSummary: 'Air quality is moderate.',
    actions: [VALID_GEMINI_ACTION],
  };

  it('should accept a valid Gemini response', () => {
    expect(geminiResponseSchema.safeParse(validResponse).success).toBe(true);
  });

  it.each([
    ['invalid risk level', { ...validResponse, riskLevel: 'extreme' }],
    ['empty actions', { ...validResponse, actions: [] }],
    [
      'too many actions',
      { ...validResponse, actions: Array.from({ length: 21 }, () => VALID_GEMINI_ACTION) },
    ],
    ['empty title', { ...validResponse, actions: [{ ...VALID_GEMINI_ACTION, title: '' }] }],
    [
      'invalid category',
      { ...validResponse, actions: [{ ...VALID_GEMINI_ACTION, category: 'lunch-break' }] },
    ],
    ['emoji icon', { ...validResponse, actions: [{ ...VALID_GEMINI_ACTION, icon: '🌅' }] }],
  ])('should reject response with %s', (_label, payload) => {
    expect(geminiResponseSchema.safeParse(payload).success).toBe(false);
  });
});

describe('Open-Meteo upstream schemas', () => {
  it('should accept valid Open-Meteo AQI payload and reject invalid types', () => {
    const valid = openMeteoAqiResponseSchema.safeParse({
      current: {
        time: '2026-01-15T12:00:00Z',
        us_aqi: 55,
        pm2_5: 14.2,
        pm10: 25.1,
        nitrogen_dioxide: 18.5,
        ozone: 32.0,
        sulphur_dioxide: 5.2,
        carbon_monoxide: 210.0,
      },
    });
    expect(valid.success).toBe(true);

    const invalid = openMeteoAqiResponseSchema.safeParse({
      current: { time: 12345, us_aqi: 'not-a-number' },
    });
    expect(invalid.success).toBe(false);
  });

  it('should accept valid Open-Meteo geocoding payloads with or without results', () => {
    const withResults = openMeteoGeoResponseSchema.safeParse({
      results: [
        {
          id: 1,
          name: 'London',
          country: 'United Kingdom',
          country_code: 'GB',
          latitude: 51.5,
          longitude: -0.1,
        },
      ],
    });
    expect(withResults.success).toBe(true);
    expect(openMeteoGeoResponseSchema.safeParse({}).success).toBe(true);
  });
});

describe('Client API response schemas', () => {
  it('should validate generic createApiResponseSchema with success and failure payloads', () => {
    const stringResponseSchema = createApiResponseSchema(z.string());
    expect(stringResponseSchema.safeParse({ success: true, data: 'hello' }).success).toBe(true);
    expect(
      stringResponseSchema.safeParse({
        success: false,
        error: 'Not found',
        code: 'ERR_NOT_FOUND',
      }).success,
    ).toBe(true);
  });

  it('should validate geocoding, AQI, and advice API response envelopes', () => {
    expect(
      geocodingApiResponseSchema.safeParse({
        success: true,
        data: [
          {
            id: 1,
            name: 'Delhi',
            country: 'India',
            countryCode: 'IN',
            latitude: 28.6,
            longitude: 77.2,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      aqiApiResponseSchema.safeParse({
        success: true,
        data: {
          aqi: 72,
          category: 'Moderate',
          pollutants: [{ name: 'pm2_5', displayName: 'PM2.5', value: 22.4, unit: 'µg/m³' }],
          dominantPollutant: 'pm2_5',
          timestamp: '2026-01-15T12:00:00Z',
        },
      }).success,
    ).toBe(true);

    expect(
      adviceApiResponseSchema.safeParse({
        success: true,
        data: {
          riskLevel: 'moderate',
          riskSummary: 'Moderate air pollution level.',
          actions: [
            {
              category: 'outdoor-activity',
              title: 'Shift workout indoors',
              description: 'Avoid running outdoors during peak traffic.',
              impact: 'Reduces particulate exposure by 60%.',
              benefit: 'High',
              icon: 'shield',
            },
          ],
          isBasicMode: false,
          personalization: 'ai',
        },
      }).success,
    ).toBe(true);
  });
});

describe('Application error classes', () => {
  it('should construct AppError and ValidationError accurately', () => {
    const defaultError = new AppError('Server error');
    expect(defaultError.message).toBe('Server error');
    expect(defaultError.statusCode).toBe(500);
    expect(defaultError.code).toBe('INTERNAL_ERROR');
    expect(defaultError.name).toBe('AppError');

    expect(new AppError('Status only', 403).statusCode).toBe(403);
    const customError = new AppError('Custom error', 503, 'SERVICE_UNAVAILABLE');
    expect(customError.statusCode).toBe(503);
    expect(customError.code).toBe('SERVICE_UNAVAILABLE');

    const validationErr = new ValidationError('Bad request');
    expect(validationErr.statusCode).toBe(400);
    expect(validationErr.code).toBe('VALIDATION_ERROR');
  });

  it('should construct UpstreamApiError and ApiClientError with defaults and overrides', () => {
    const defaultUpstream = new UpstreamApiError();
    expect(defaultUpstream.statusCode).toBe(502);
    expect(defaultUpstream.code).toBe('UPSTREAM_API_ERROR');
    expect(defaultUpstream.message).toBe('Upstream service returned an invalid response');
    expect(new UpstreamApiError('Custom message').statusCode).toBe(502);
    expect(new UpstreamApiError('Downstream timeout', 504).statusCode).toBe(504);

    expect(new ApiClientError('Client error').statusCode).toBe(500);
    expect(new ApiClientError('Custom status', 422).statusCode).toBe(422);
    const clientErr = new ApiClientError('Client failure', 404, 'NOT_FOUND');
    expect(clientErr.statusCode).toBe(404);
    expect(clientErr.code).toBe('NOT_FOUND');
  });
});

describe('Standalone domain schemas', () => {
  it('should validate enum and building-block schemas', () => {
    expect(childAgeGroupSchema.safeParse('toddler').success).toBe(true);
    expect(childAgeGroupSchema.safeParse('invalid').success).toBe(false);
    expect(healthConditionSchema.safeParse('asthma').success).toBe(true);
    expect(homeTypeSchema.safeParse('apartment').success).toBe(true);
    expect(commuteModeSchema.safeParse('bicycle').success).toBe(true);
    expect(activityLevelSchema.safeParse('high').success).toBe(true);
    expect(heatingSourceSchema.safeParse('wood').success).toBe(true);
    expect(adviceCategorySchema.safeParse('commute').success).toBe(true);
    expect(riskLevelSchema.safeParse('moderate').success).toBe(true);
    expect(aqiCategorySchema.safeParse('Moderate').success).toBe(true);
    expect(actionIconKeySchema.safeParse(ACTION_ICON_KEYS[0]).success).toBe(true);
    expect(latitudeSchema.safeParse('28.61').success).toBe(true);
    expect(longitudeSchema.safeParse('77.21').success).toBe(true);
  });

  it('should validate object building-block schemas', () => {
    expect(
      pollutantReadingSchema.safeParse({
        name: 'pm2_5',
        displayName: 'PM2.5',
        value: 25,
        unit: 'µg/m³',
      }).success,
    ).toBe(true);

    expect(
      geocodingResultSchema.safeParse({
        id: 1,
        name: 'Delhi',
        country: 'India',
        countryCode: 'IN',
        latitude: 28.61,
        longitude: 77.21,
      }).success,
    ).toBe(true);

    expect(
      openMeteoGeoResultSchema.safeParse({
        id: 1,
        name: 'Delhi',
        country: 'India',
        country_code: 'IN',
        latitude: 28.61,
        longitude: 77.21,
      }).success,
    ).toBe(true);

    expect(
      openMeteoAqiCurrentSchema.safeParse({
        time: '2026-01-15T10:00:00Z',
        us_aqi: 55,
        pm2_5: 20,
        pm10: 35,
        nitrogen_dioxide: 12,
        ozone: 25,
        sulphur_dioxide: 8,
        carbon_monoxide: 300,
      }).success,
    ).toBe(true);

    expect(
      personalizedActionSchema.safeParse({
        category: 'commute',
        title: 'Title',
        description: 'Desc',
        impact: 'Impact',
        benefit: 'Benefit',
        icon: 'car',
      }).success,
    ).toBe(true);
  });
});
