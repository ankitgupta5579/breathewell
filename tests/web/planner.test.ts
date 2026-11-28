/**
 * Tests for Step 3: Hero, Unified Planner card, More Details toggle, and disabled submit button.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';

import type { UserContext } from '../../src/shared/types.js';
import {
  initContextForm,
  setContextFormLocationSelected,
} from '../../src/web/components/context-form.js';
import { renderHero } from '../../src/web/components/hero.js';
import { renderNavbar } from '../../src/web/components/navbar.js';

describe('Step 3: Hero Component', () => {
  it('should render correct headline and supporting copy without mock stats', () => {
    const container = document.createElement('div');
    renderHero(container);

    const eyebrow = container.querySelector('.hero-eyebrow');
    expect(eyebrow).toBeNull();

    const h1 = container.querySelector('h1.hero-headline');
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toBe('Breathe easier through winter smog');
    expect(h1?.textContent).not.toContain('severe');

    const lead = container.querySelector('.hero-lead');
    expect(lead?.textContent).toContain('low-emission routines');
    expect(lead?.textContent).toContain(
      'Personalized low-emission routines, indoor air tips, and sustainable alternatives for winter smog',
    );

    // Ensure no mock stats or fake AQI numbers exist in hero
    expect(container.textContent).not.toContain('AQI');
    expect(container.textContent).not.toContain('Safe window');
  });

  it('should render primary and secondary pill action buttons and focus search on click', () => {
    const container = document.createElement('div');
    const searchInput = document.createElement('input');
    searchInput.id = 'city-search';
    document.body.replaceChildren(container, searchInput);
    renderHero(container);

    const primaryBtn = container.querySelector<HTMLAnchorElement>('a.hero-btn.btn-primary');
    expect(primaryBtn?.getAttribute('href')).toBe('#planner');
    expect(primaryBtn?.textContent).toBe("Get today's plan");

    const focusSpy = vi.spyOn(searchInput, 'focus');
    primaryBtn?.click();
    expect(focusSpy).toHaveBeenCalledTimes(1);

    const secondaryBtn = container.querySelector('a.hero-btn.btn-outline');
    expect(secondaryBtn?.getAttribute('href')).toBe('#how-it-works');
    expect(secondaryBtn?.textContent).toBe('See how it works');
  });
});

function mountContextFormContainer(): void {
  const formContainer = document.createElement('div');
  formContainer.id = 'context-form';
  document.body.replaceChildren(formContainer);
}

function requireById<T extends HTMLElement>(id: string, ctor: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) {
    throw new Error(`Expected #${id} to be ${ctor.name}`);
  }
  return el;
}

function requireForm(selector: string): HTMLFormElement {
  const el = document.querySelector(selector);
  if (!(el instanceof HTMLFormElement)) {
    throw new Error(`Expected form matching ${selector}`);
  }
  return el;
}

describe('Step 3: Unified Planner - Initialization & Gating', () => {
  it('should initialize with submit button disabled and clear text explanation', () => {
    mountContextFormContainer();
    initContextForm(vi.fn());

    const submitBtn = requireById('submit-advice-btn', HTMLButtonElement);
    const disabledHint = document.getElementById('advice-disabled-hint');

    expect(submitBtn.disabled).toBe(true);
    expect(submitBtn.getAttribute('aria-disabled')).toBe('true');
    expect(disabledHint?.textContent).toContain('Select a city or use your location');
  });

  it('should toggle "More details" with aria-expanded and aria-controls', () => {
    mountContextFormContainer();
    initContextForm(vi.fn());

    const toggleBtn = requireById('more-details-toggle', HTMLButtonElement);
    const detailsSection = requireById('more-details-section', HTMLElement);

    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn.getAttribute('aria-controls')).toBe('more-details-section');
    expect(detailsSection.hidden).toBe(true);
    expect(toggleBtn.textContent).toBe('More details');

    toggleBtn.click();
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(detailsSection.hidden).toBe(false);
    expect(toggleBtn.textContent).toBe('Fewer details');

    toggleBtn.click();
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(detailsSection.hidden).toBe(true);
    expect(toggleBtn.textContent).toBe('More details');
  });

  it('should not preselect household answers and start child age group on placeholder', () => {
    mountContextFormContainer();
    initContextForm(vi.fn());

    const ageSelect = requireById('childAgeGroup', HTMLSelectElement);
    expect(ageSelect.value).toBe('');

    const placeholder = ageSelect.querySelector('option[value=""]');
    expect(placeholder).toBeInstanceOf(HTMLOptionElement);
    if (placeholder instanceof HTMLOptionElement) {
      expect(placeholder.disabled).toBe(true);
      expect(placeholder.textContent).toBe('Select age group');
    }

    const checkedInputs = document.querySelectorAll<HTMLInputElement>(
      '.context-form-grid input:checked',
    );
    expect(checkedInputs).toHaveLength(0);
  });

  it('should enable submit button only when BOTH location and child age group are chosen', () => {
    mountContextFormContainer();
    initContextForm(vi.fn());

    const submitBtn = requireById('submit-advice-btn', HTMLButtonElement);
    const disabledHint = requireById('advice-disabled-hint', HTMLElement);
    const ageSelect = requireById('childAgeGroup', HTMLSelectElement);

    expect(submitBtn.disabled).toBe(true);
    expect(submitBtn.getAttribute('aria-disabled')).toBe('true');
    expect(disabledHint.textContent).toContain('Select a city or use your location');

    setContextFormLocationSelected(true, 'London, United Kingdom');
    expect(submitBtn.disabled).toBe(true);
    expect(disabledHint.textContent).toBe('Select a child age group to generate your plan.');

    ageSelect.value = 'infant';
    ageSelect.dispatchEvent(new Event('change'));
    expect(submitBtn.disabled).toBe(false);
    expect(submitBtn.hasAttribute('aria-disabled')).toBe(false);
    expect(disabledHint.textContent).toBe('Location: London, United Kingdom');

    ageSelect.value = '';
    ageSelect.dispatchEvent(new Event('change'));
    expect(submitBtn.disabled).toBe(true);
    expect(disabledHint.textContent).toBe('Select a child age group to generate your plan.');

    ageSelect.value = 'infant';
    ageSelect.dispatchEvent(new Event('change'));
    setContextFormLocationSelected(false);
    expect(submitBtn.disabled).toBe(true);
    expect(disabledHint.textContent).toContain('Select a city or use your location');
  });
});

describe('Step 3: Unified Planner - Submission & Interactions', () => {
  it('should not submit form when button is disabled', () => {
    mountContextFormContainer();
    const onSubmit = vi.fn<(context: UserContext) => void>();
    initContextForm(onSubmit);

    const form = requireForm('form.context-form');
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('should submit valid context data when button is enabled and valid inputs provided', () => {
    mountContextFormContainer();
    const onSubmit = vi.fn<(context: UserContext) => void>();
    initContextForm(onSubmit);

    setContextFormLocationSelected(true, 'Delhi');

    const ageSelect = requireById('childAgeGroup', HTMLSelectElement);
    ageSelect.value = 'infant';
    ageSelect.dispatchEvent(new Event('change'));

    requireById('healthConditions-none', HTMLInputElement).checked = true;
    requireById('homeType-apartment', HTMLInputElement).checked = true;
    requireById('commuteMode-car', HTMLInputElement).checked = true;

    const form = requireForm('form.context-form');
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submittedContext = onSubmit.mock.calls[0]?.[0];
    expect(submittedContext?.childAgeGroup).toBe('infant');
    expect(submittedContext?.healthConditions).toEqual(['none']);
    expect(submittedContext?.homeType).toBe('apartment');
    expect(submittedContext?.commuteMode).toBe('car');
  });

  it('displays validation guidance in the hint when incomplete form fields are submitted', () => {
    mountContextFormContainer();
    const onSubmit = vi.fn<(context: UserContext) => void>();
    initContextForm(onSubmit);

    setContextFormLocationSelected(true, 'Delhi');
    const ageSelect = requireById('childAgeGroup', HTMLSelectElement);
    ageSelect.value = 'infant';
    ageSelect.dispatchEvent(new Event('change'));

    const form = requireForm('form.context-form');
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(onSubmit).not.toHaveBeenCalled();
    const hint = document.getElementById('advice-disabled-hint');
    expect(hint?.textContent).toBeTruthy();
  });
});

describe('Step 3: Unified Planner - Chips & Navbar Focus', () => {
  it('handles missing healthConditions-none checkbox safely when configuring exclusivity', async () => {
    const { setupHealthConditionsExclusive } =
      await import('../../src/web/components/context-form-helpers.js');
    const emptyForm = document.createElement('form');
    expect(() => {
      setupHealthConditionsExclusive(emptyForm);
    }).not.toThrow();
  });

  it('should focus the city search input when navbar Check Your Area is clicked', () => {
    const header = document.createElement('header');
    header.id = 'header';
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.id = 'city-search';
    document.body.replaceChildren(header, searchInput);
    renderNavbar(header);

    const focusSpy = vi.spyOn(searchInput, 'focus');

    const cta = header.querySelector<HTMLAnchorElement>('a.nav-cta');
    cta?.click();

    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('should enforce exclusive "None" behavior on health condition chips', () => {
    mountContextFormContainer();
    initContextForm(vi.fn());

    const noneChip = requireById('healthConditions-none', HTMLInputElement);
    const asthmaChip = requireById('healthConditions-asthma', HTMLInputElement);
    const allergiesChip = requireById('healthConditions-allergies', HTMLInputElement);

    expect(noneChip.checked).toBe(false);
    expect(asthmaChip.checked).toBe(false);

    asthmaChip.click();
    expect(asthmaChip.checked).toBe(true);
    expect(noneChip.checked).toBe(false);

    allergiesChip.click();
    expect(allergiesChip.checked).toBe(true);
    expect(asthmaChip.checked).toBe(true);
    expect(noneChip.checked).toBe(false);

    noneChip.click();
    expect(noneChip.checked).toBe(true);
    expect(asthmaChip.checked).toBe(false);
    expect(allergiesChip.checked).toBe(false);
  });
});

describe('Layout Fidelity: Planner Tabs & Location Pill', () => {
  it('should initialize planner tabs with accessible WAI-ARIA roles, roving tabindex, and hint', async () => {
    const { initPlannerTabs, setPlannerTabsEnabled } =
      await import('../../src/web/components/planner-tabs.js');
    const container = document.createElement('div');
    initPlannerTabs(container);

    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();

    const tabs = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]?.tabIndex).toBe(0);
    expect(tabs[0]?.getAttribute('aria-disabled')).toBe('true');
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('false');
    expect(tabs[1]?.tabIndex).toBe(-1);

    const hint = container.querySelector('#tabs-disabled-hint');
    expect(hint?.textContent).toBe('Generate a plan to see these');

    setPlannerTabsEnabled(true);
    expect(tabs[0]?.hasAttribute('aria-disabled')).toBe(false);
    expect(hint?.hasAttribute('hidden')).toBe(true);
  });

  it('should render location and real AQI pill only when requested', async () => {
    const { renderLocationPill, clearLocationPill } =
      await import('../../src/web/components/location-pill.js');
    const container = document.createElement('div');

    renderLocationPill(container, {
      locationName: 'Delhi, India',
      aqi: 182,
      category: 'Unhealthy',
    });

    const pill = container.querySelector('.location-aqi-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('role')).toBe('status');
    expect(pill?.textContent).toContain('Delhi, India');
    expect(pill?.textContent).toContain('AQI 182');
    expect(pill?.textContent).toContain('Unhealthy');
    expect(pill?.querySelector('svg.icon-pin')).not.toBeNull();

    clearLocationPill(container);
    expect(container.children).toHaveLength(0);
  });
});
