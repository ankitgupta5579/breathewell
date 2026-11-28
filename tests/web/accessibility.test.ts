/**
 * Frontend accessibility tests with jsdom and axe-core.
 *
 * Hydrates the actual index.html shell using production UI renderers
 * and validates WCAG 2.1 AA compliance and landmark integrity.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { AqiData, PersonalizedAdvice } from '@shared/types.js';
import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { renderAdvicePlan } from '../../src/web/components/advice-plan.js';
import { renderAqiDisplay } from '../../src/web/components/aqi-display.js';
import { initContextForm } from '../../src/web/components/context-form.js';
import { renderFooter } from '../../src/web/components/footer.js';
import { renderHero } from '../../src/web/components/hero.js';
import { renderHowItWorks } from '../../src/web/components/how-it-works.js';
import { initLocationSearch } from '../../src/web/components/location-search.js';
import { renderNavbar } from '../../src/web/components/navbar.js';
import { initPlannerTabs } from '../../src/web/components/planner-tabs.js';
import { mountIfPresent } from '../../src/web/utils/dom.js';

const INDEX_HTML_PATH = resolve(import.meta.dirname, '../../index.html');
const REAL_HTML = readFileSync(INDEX_HTML_PATH, 'utf8');

const SAMPLE_AQI: AqiData = {
  aqi: 142,
  category: 'Unhealthy for Sensitive Groups',
  dominantPollutant: 'pm2_5',
  timestamp: '2026-11-22T10:00:00Z',
  pollutants: [{ name: 'pm2_5', displayName: 'PM2.5', value: 52, unit: 'µg/m³' }],
};

const SAMPLE_ADVICE: PersonalizedAdvice = {
  riskLevel: 'high',
  riskSummary: 'High smog levels for young children today.',
  actions: [
    {
      category: 'morning-routine',
      title: 'Check AQI before opening windows',
      description: 'Keep windows closed until pollution drops.',
      impact: 'Limits PM2.5 infiltration.',
      benefit: 'High',
      icon: 'sun',
    },
  ],
  isBasicMode: false,
  personalization: 'ai',
};

function setupRealHydratedDom(): Document {
  const dom = new JSDOM(REAL_HTML);
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLButtonElement: window.HTMLButtonElement,
  });

  mountIfPresent('app-header', renderNavbar);
  mountIfPresent('hero', renderHero);
  mountIfPresent('planner-tabs-container', initPlannerTabs);
  mountIfPresent('how-it-works', renderHowItWorks);
  mountIfPresent('app-footer', renderFooter);
  initLocationSearch(() => {});
  initContextForm(() => {});
  renderAqiDisplay(SAMPLE_AQI);
  renderAdvicePlan(SAMPLE_ADVICE);

  return window.document;
}

describe('Accessibility (axe-core WCAG 2.1 AA)', () => {
  let doc: Document;

  beforeEach(() => {
    doc = setupRealHydratedDom();
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'window');
  });

  it('passes axe-core WCAG 2.1 AA audit on hydrated application DOM', async () => {
    const results = await axe.run(doc.documentElement, {
      rules: {
        region: { enabled: true },
        'color-contrast': { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('passes axe-core WCAG 2.1 AA audit against raw index.html shell', async () => {
    const shellDom = new JSDOM(REAL_HTML);
    const results = await axe.run(shellDom.window.document.documentElement, {
      rules: {
        region: { enabled: true },
        'color-contrast': { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);
  }, 30_000);
});

describe('Semantic Landmarks & Form Accessibility', () => {
  let doc: Document;

  beforeEach(() => {
    doc = setupRealHydratedDom();
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'window');
  });

  it('renders valid document language, skip link, banner, main, and labeled sections', () => {
    expect(doc.documentElement.getAttribute('lang')).toBe('en');
    expect(doc.querySelector('.skip-link')?.getAttribute('href')).toBe('#main-content');
    expect(doc.getElementById('main-content')?.tagName).toBe('MAIN');
    expect(doc.querySelector('header[role="banner"]')).not.toBeNull();
    expect(doc.querySelectorAll('section[aria-label]').length).toBeGreaterThanOrEqual(4);
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('h1')?.textContent).toBe('Breathe easier through winter smog');
  });

  it('pairs every form control with a label and sets aria-live & decorative aria-hidden', () => {
    const inputs = doc.querySelectorAll('input, select');
    expect(inputs.length).toBeGreaterThan(0);

    for (const input of inputs) {
      const id = input.getAttribute('id');
      expect(id).toBeTruthy();
      if (id) {
        expect(doc.querySelector(`label[for="${id}"]`)).not.toBeNull();
      }
    }

    expect(doc.getElementById('error-banner')?.getAttribute('aria-live')).toBe('assertive');
    expect(doc.getElementById('loading')?.getAttribute('aria-live')).toBe('polite');
    expect(doc.getElementById('search-results')?.getAttribute('role')).toBe('listbox');
    expect(doc.querySelector('.aqi-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(doc.querySelector('.disclaimer-icon')?.getAttribute('aria-hidden')).toBe('true');
  });
});
