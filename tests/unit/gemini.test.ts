/**
 * Unit tests for Gemini personalizeAdvice orchestration, caching, retry, and timeout handling.
 */

import { GEMINI_TIMEOUT_MS } from '@shared/constants.js';
import type { AqiData, RulesEngineOutput, UserContext } from '@shared/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGenerateContent } = vi.hoisted(() => {
  const mockGenerateContent = vi.fn();
  return { mockGenerateContent };
});

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    public models = {
      generateContent: mockGenerateContent,
    };
  },
}));

import { clearGeminiCache, personalizeAdvice } from '../../src/server/services/gemini.service.js';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockGenerateContent.mockReset();
  clearGeminiCache();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function makeRulesOutput(): RulesEngineOutput {
  return {
    riskLevel: 'moderate',
    riskSummary: 'AQI is moderate.',
    actions: [
      {
        category: 'morning-routine',
        title: 'Check AQI before opening windows',
        description: 'Check the AQI before opening windows.',
        impact: 'Prevents pollutants from entering.',
        benefit: 'High',
        icon: 'sun',
      },
    ],
  };
}

function makeAqiData(): AqiData {
  return {
    aqi: 85,
    category: 'Moderate',
    pollutants: [{ name: 'pm2_5', displayName: 'PM2.5', value: 30, unit: 'µg/m³' }],
    dominantPollutant: 'pm2_5',
    timestamp: '2026-01-15T10:00:00Z',
  };
}

function makeContext(): UserContext {
  return {
    childAgeGroup: 'toddler',
    healthConditions: ['none'],
    homeType: 'apartment',
    commuteMode: 'car',
    activityLevel: 'moderate',
    heatingSource: 'gas',
  };
}

function makeValidResponseJson(riskSummary: string): string {
  return JSON.stringify({
    riskLevel: 'moderate',
    riskSummary,
    actions: [
      {
        category: 'morning-routine',
        title: 'Ventilate carefully',
        description: 'Open windows briefly at noon.',
        impact: 'Reduces stale air.',
        benefit: 'High',
        icon: 'sun',
      },
    ],
  });
}

describe('personalizeAdvice - success & caching', () => {
  it('should return AI personalized advice on successful Gemini API response', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: makeValidResponseJson('Tailored advice for your family.'),
    });

    const result = await personalizeAdvice({
      rulesOutput: makeRulesOutput(),
      aqiData: makeAqiData(),
      context: makeContext(),
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    });

    expect(result.isBasicMode).toBe(false);
    expect(result.personalization).toBe('ai');
    expect(result.riskSummary).toBe('Tailored advice for your family.');
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0]?.title).toBe('Ventilate carefully');
  });

  it('should serve cached AI advice on repeat requests without calling Gemini again', async () => {
    const validJson = makeValidResponseJson('Cached tailored advice.');
    mockGenerateContent.mockResolvedValueOnce({ text: validJson });

    const options = {
      rulesOutput: makeRulesOutput(),
      aqiData: makeAqiData(),
      context: makeContext(),
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    };

    const first = await personalizeAdvice(options);
    const second = await personalizeAdvice(options);

    expect(first.riskSummary).toBe('Cached tailored advice.');
    expect(second).toEqual(first);
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);

    mockGenerateContent.mockResolvedValueOnce({ text: validJson });
    const third = await personalizeAdvice({
      ...options,
      context: { ...makeContext(), homeType: 'house' },
    });
    expect(third.personalization).toBe('ai');
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  it('separates cache entries for dominant pollutants while ignoring healthConditions order', async () => {
    mockGenerateContent.mockResolvedValue({
      text: makeValidResponseJson('Tailored response'),
    });

    const baseAqi = makeAqiData();
    await personalizeAdvice({
      rulesOutput: makeRulesOutput(),
      aqiData: { ...baseAqi, dominantPollutant: 'pm2_5' },
      context: { ...makeContext(), healthConditions: ['asthma', 'allergies'] },
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    });

    await personalizeAdvice({
      rulesOutput: makeRulesOutput(),
      aqiData: { ...baseAqi, dominantPollutant: 'pm2_5' },
      context: { ...makeContext(), healthConditions: ['allergies', 'asthma'] },
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    });
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);

    await personalizeAdvice({
      rulesOutput: makeRulesOutput(),
      aqiData: { ...baseAqi, dominantPollutant: 'ozone' },
      context: { ...makeContext(), healthConditions: ['allergies', 'asthma'] },
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    });
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });
});

describe('personalizeAdvice - retry, timeout & fallback', () => {
  it('should retry once when the initial call fails and succeed on retry', async () => {
    mockGenerateContent
      .mockRejectedValueOnce(new Error('503 Service Unavailable'))
      .mockResolvedValueOnce({ text: makeValidResponseJson('Tailored advice after retry.') });

    const result = await personalizeAdvice({
      rulesOutput: makeRulesOutput(),
      aqiData: makeAqiData(),
      context: makeContext(),
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    });

    expect(result.isBasicMode).toBe(false);
    expect(result.personalization).toBe('ai');
    expect(result.riskSummary).toBe('Tailored advice after retry.');
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['empty key', '', 'gemini-flash-lite-latest', 'API key required'],
    ['invalid key', 'fake-api-key-12345', 'gemini-flash-lite-latest', 'API key not valid'],
    ['invalid model', 'fake-key', 'nonexistent-model-999', 'Model not found'],
  ])('falls back cleanly for %s', async (_label, apiKey, modelName, errorMessage) => {
    mockGenerateContent.mockRejectedValue(new Error(errorMessage));
    const rulesOutput = makeRulesOutput();

    const result = await personalizeAdvice({
      rulesOutput,
      aqiData: makeAqiData(),
      context: makeContext(),
      apiKey,
      modelName,
    });

    expect(result.isBasicMode).toBe(true);
    expect(result.personalization).toBe('basic');
    expect(result.riskSummary).toBe(rulesOutput.riskSummary);
  });

  it('should fall back to basic mode when Gemini returns malformed response', async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: 'Not a valid JSON payload' });

    const result = await personalizeAdvice({
      rulesOutput: makeRulesOutput(),
      aqiData: makeAqiData(),
      context: makeContext(),
      apiKey: 'fake-key',
      modelName: 'gemini-flash-lite-latest',
    });

    expect(result.isBasicMode).toBe(true);
    expect(result.personalization).toBe('basic');
    expect(result.riskLevel).toBe('moderate');
  });

  it('falls back cleanly when Gemini request exceeds GEMINI_TIMEOUT_MS', async () => {
    vi.useFakeTimers();
    try {
      mockGenerateContent.mockImplementation(() => new Promise(() => {}));
      const rulesOutput = makeRulesOutput();
      const pending = personalizeAdvice({
        rulesOutput,
        aqiData: makeAqiData(),
        context: makeContext(),
        apiKey: 'fake-key',
        modelName: 'gemini-flash-lite-latest',
      });

      await vi.advanceTimersByTimeAsync(GEMINI_TIMEOUT_MS + 10);
      const result = await pending;

      expect(result.isBasicMode).toBe(true);
      expect(result.personalization).toBe('basic');
      expect(result.riskSummary).toBe(rulesOutput.riskSummary);
    } finally {
      vi.useRealTimers();
    }
  });
});
