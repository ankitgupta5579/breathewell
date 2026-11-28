/**
 * Regression tests ensuring all primary inputs, keyboard shortcuts, form
 * validation feedback, tab guards, and city-switch resets submit reliably.
 *
 * @vitest-environment jsdom
 */

import type { AqiData, GeocodingResult, PersonalizedAdvice } from '@shared/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetchAdvice, mockFetchAqi, mockSearchCities } = vi.hoisted(() => ({
  mockFetchAdvice: vi.fn(),
  mockFetchAqi: vi.fn(),
  mockSearchCities: vi.fn(),
}));

vi.mock('../../src/web/api/client.js', () => ({
  fetchAdvice: mockFetchAdvice,
  fetchAqi: mockFetchAqi,
  searchCities: mockSearchCities,
}));

import {
  initContextForm,
  setContextFormLocationSelected,
} from '../../src/web/components/context-form.js';
import { initLocationSearch } from '../../src/web/components/location-search.js';
import { initPlannerTabs } from '../../src/web/components/planner-tabs.js';
import { initApp } from '../../src/web/main.js';

const DELHI: GeocodingResult = {
  id: 1,
  name: 'Delhi',
  country: 'India',
  countryCode: 'IN',
  latitude: 28.61,
  longitude: 77.21,
};

const LONDON: GeocodingResult = {
  id: 2,
  name: 'London',
  country: 'United Kingdom',
  countryCode: 'GB',
  latitude: 51.51,
  longitude: -0.13,
};

const MOCK_AQI: AqiData = {
  aqi: 155,
  category: 'Unhealthy',
  dominantPollutant: 'pm2_5',
  timestamp: '2026-11-28T06:00:00Z',
  pollutants: [{ name: 'pm2_5', displayName: 'PM2.5', value: 64.2, unit: 'µg/m³' }],
};

const MOCK_ADVICE: PersonalizedAdvice = {
  riskLevel: 'high',
  riskSummary: 'Keep windows shut during peak smog.',
  actions: [
    {
      category: 'morning-routine',
      title: 'Monitor morning air',
      description: 'Avoid outdoor play before noon.',
      impact: 'Reduces PM2.5 exposure.',
      benefit: 'High',
      icon: 'sun',
    },
  ],
  isBasicMode: false,
  personalization: 'ai',
};

function makeBox(tag: keyof HTMLElementTagNameMap, id: string, hidden = false): HTMLElement {
  const el = document.createElement(tag);
  el.id = id;
  if (hidden) {
    el.hidden = true;
  }
  return el;
}

function requireById<T extends HTMLElement>(id: string, ctor: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) {
    throw new Error(`Expected #${id} to match ${ctor.name}`);
  }
  return el;
}

function setupFullDom(): void {
  const aqiSection = makeBox('section', 'aqi-section', true);
  aqiSection.appendChild(makeBox('div', 'aqi-display'));
  const adviceSection = makeBox('section', 'advice-section', true);
  adviceSection.appendChild(makeBox('div', 'advice-plan'));
  document.body.replaceChildren(
    makeBox('header', 'app-header'),
    makeBox('div', 'hero'),
    makeBox('div', 'planner-tabs-container'),
    makeBox('div', 'location-search'),
    makeBox('div', 'location-pill-container'),
    makeBox('div', 'context-form'),
    makeBox('div', 'error-banner'),
    makeBox('div', 'loading'),
    makeBox('div', 'success-banner'),
    makeBox('div', 'results'),
    aqiSection,
    adviceSection,
    makeBox('section', 'how-it-works'),
    makeBox('footer', 'app-footer'),
  );
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function fillContextAndSubmit(form: HTMLFormElement): void {
  const age = requireById('childAgeGroup', HTMLSelectElement);
  age.value = 'infant';
  age.dispatchEvent(new Event('change'));
  requireById('healthConditions-none', HTMLInputElement).checked = true;
  requireById('homeType-apartment', HTMLInputElement).checked = true;
  requireById('commuteMode-car', HTMLInputElement).checked = true;
  form.dispatchEvent(new Event('submit', { cancelable: true }));
}

describe('Primary Search Input Enter & Keyboard Resilience', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.replaceChildren(makeBox('div', 'location-search'));
    mockSearchCities.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('selects top city immediately when pressing Enter before debounce completes', async () => {
    const onSelect = vi.fn();
    mockSearchCities.mockResolvedValueOnce([DELHI, LONDON]);
    initLocationSearch(onSelect);

    const field = requireById('city-search', HTMLInputElement);
    field.value = 'Delhi';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await flushMicrotasks();

    expect(mockSearchCities).toHaveBeenCalledWith('Delhi');
    expect(onSelect).toHaveBeenCalledWith(DELHI);
    expect(field.value).toBe('Delhi, India');
    expect(field.getAttribute('aria-expanded')).toBe('false');
  });

  it('flags search hint on too-short Enter and supports Arrow/Escape navigation', async () => {
    const onSelect = vi.fn();
    mockSearchCities.mockResolvedValueOnce([DELHI, LONDON]);
    initLocationSearch(onSelect);

    const field = requireById('city-search', HTMLInputElement);
    const hint = requireById('search-hint', HTMLElement);

    field.value = 'a';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(hint.classList.contains('is-error')).toBe(true);

    field.value = 'Delhi';
    field.dispatchEvent(new Event('input'));
    expect(hint.classList.contains('is-error')).toBe(false);
    vi.advanceTimersByTime(300);
    await vi.runAllTimersAsync();

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    const options = document.querySelectorAll<HTMLElement>('.search-result-item');
    expect(document.activeElement).toBe(options[0]);

    options[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    expect(document.activeElement).toBe(options[1]);

    options[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
    expect(document.activeElement).toBe(options[0]);

    options[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
    expect(document.activeElement).toBe(field);

    options[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(document.activeElement).toBe(field);
    expect(document.querySelectorAll('.search-result-item')).toHaveLength(0);
  });
});

describe('Search Snapshot Enter & Escape Handling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.replaceChildren(makeBox('div', 'location-search'));
    mockSearchCities.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('selects top cached snapshot city on Enter and clears options on Escape', async () => {
    const onSelect = vi.fn();
    mockSearchCities.mockResolvedValueOnce([DELHI, LONDON]);
    initLocationSearch(onSelect);

    const field = requireById('city-search', HTMLInputElement);
    field.value = 'Delhi';
    field.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    await vi.runAllTimersAsync();

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await flushMicrotasks();
    expect(mockSearchCities).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(DELHI);

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(field.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('Form Missing-Field Highlights & Disabled Tabs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockSearchCities.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('highlights missing chip fieldsets with readable message and clears on change', () => {
    document.body.replaceChildren(makeBox('div', 'context-form'));
    const onSubmit = vi.fn();
    initContextForm(onSubmit);
    setContextFormLocationSelected(true, 'Delhi, India');

    const age = requireById('childAgeGroup', HTMLSelectElement);
    const hint = requireById('advice-disabled-hint', HTMLElement);
    const form = document.querySelector('form.context-form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected context form');
    }

    age.value = 'infant';
    age.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(hint.classList.contains('is-error')).toBe(true);
    expect(hint.textContent).not.toContain('Invalid option');
    expect(
      form.querySelector('fieldset[data-field="homeType"]')?.classList.contains('is-invalid'),
    ).toBe(true);

    for (const id of ['healthConditions-none', 'homeType-apartment', 'commuteMode-car']) {
      const chip = requireById(id, HTMLInputElement);
      chip.checked = true;
      chip.dispatchEvent(new Event('change', { bubbles: true }));
    }

    expect(hint.classList.contains('is-error')).toBe(false);
    expect(form.querySelectorAll('.is-invalid')).toHaveLength(0);
  });

  it('ignores clicks on disabled planner tabs before a plan is generated', () => {
    const container = makeBox('div', 'planner-tabs-container');
    document.body.replaceChildren(container);
    const onChange = vi.fn();
    initPlannerTabs(container, onChange);

    const tabs = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs[1]?.click();

    expect(onChange).not.toHaveBeenCalled();
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('false');
  });
});

describe('City Switch Stale Advice Reset', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn();
    Object.defineProperty(window, 'matchMedia', {
      value: vi.fn().mockReturnValue({ matches: true }),
      writable: true,
    });
    mockSearchCities.mockReset();
    mockFetchAqi.mockReset();
    mockFetchAdvice.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clears stale personalized advice when user selects a different city', async () => {
    setupFullDom();
    initApp();
    mockSearchCities.mockResolvedValueOnce([DELHI]);
    mockFetchAqi.mockResolvedValueOnce(MOCK_AQI);
    mockFetchAdvice.mockResolvedValueOnce(MOCK_ADVICE);

    const field = requireById('city-search', HTMLInputElement);
    field.value = 'Delhi';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await flushMicrotasks();

    const form = document.querySelector('form.context-form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected context form');
    }
    fillContextAndSubmit(form);
    await flushMicrotasks();
    expect(document.getElementById('advice-section')?.hidden).toBe(false);

    mockSearchCities.mockResolvedValueOnce([LONDON]);
    mockFetchAqi.mockResolvedValueOnce({ ...MOCK_AQI, aqi: 30, category: 'Good' });
    field.value = 'London';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await flushMicrotasks();

    expect(document.getElementById('advice-section')?.hidden).toBe(true);
    expect(document.getElementById('advice-plan')?.children).toHaveLength(0);
    expect(document.getElementById('tab-indoor-air')?.getAttribute('aria-disabled')).toBe('true');
  });
});
