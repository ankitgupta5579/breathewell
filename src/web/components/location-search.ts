/**
 * Location search component with city autocomplete, Enter-to-select, and geolocation.
 */

import { MIN_SEARCH_LENGTH, SEARCH_DEBOUNCE_MS } from '@shared/constants.js';
import type { GeocodingResult } from '@shared/types.js';

import { searchCities } from '../api/client.js';
import { debounce } from '../utils/debounce.js';
import { clearChildren, getElement, createElement, setText } from '../utils/dom.js';

import { handleGeolocation } from './geolocation.js';
import { createLocationPinIcon } from './icons.js';
import {
  applyCitySelection,
  clearSearchResults,
  createCityOption,
  renderStatusItem,
  type LocationCallback,
  type OptionRenderContext,
  type SearchSnapshot,
} from './location-search-helpers.js';

interface FieldKeyContext {
  readonly e: KeyboardEvent;
  readonly ctx: OptionRenderContext;
  readonly hint: HTMLElement;
  readonly debouncedSearch: { cancel: () => void };
}

/** Initializes the location search component. */
export function initLocationSearch(onSelect: LocationCallback): void {
  const container = getElement('location-search');
  const { label, inputRow, field, hint, results, geoBtn } = createSearchControls();
  const snapshot: SearchSnapshot = { query: '', cities: [] };
  const ctx: OptionRenderContext = { field, listEl: results, snapshot, onSelect };

  container.append(label, inputRow, hint, results);

  const debouncedSearch = debounce((query: string) => {
    void handleSearch(query, ctx);
  }, SEARCH_DEBOUNCE_MS);

  field.addEventListener('input', () => {
    hint.classList.remove('is-error');
    const query = field.value.trim();
    if (query.length < MIN_SEARCH_LENGTH) {
      debouncedSearch.cancel();
      clearSearchResults(results, field, snapshot);
      return;
    }
    debouncedSearch(query);
  });

  field.addEventListener('keydown', (e: KeyboardEvent) => {
    handleSearchFieldKeydown({ e, ctx, hint, debouncedSearch });
  });

  geoBtn.addEventListener('click', () => {
    hint.classList.remove('is-error');
    void handleGeolocation(onSelect, geoBtn);
  });
}

/** Handles Enter, ArrowDown, and Escape key actions in the search input. */
function handleSearchFieldKeydown({ e, ctx, hint, debouncedSearch }: FieldKeyContext): void {
  const { field, listEl, snapshot } = ctx;
  if (e.key === 'Escape') {
    clearSearchResults(listEl, field, snapshot);
    return;
  }
  if (e.key === 'ArrowDown') {
    const first = listEl.querySelector<HTMLElement>('.search-result-item');
    if (first) {
      e.preventDefault();
      first.focus();
    }
    return;
  }
  if (e.key !== 'Enter') {
    return;
  }
  e.preventDefault();
  debouncedSearch.cancel();
  const query = field.value.trim();
  if (query.length < MIN_SEARCH_LENGTH) {
    hint.classList.add('is-error');
    return;
  }
  void selectTopMatch(query, ctx);
}

/** Immediately selects the first matching city when user presses Enter. */
async function selectTopMatch(query: string, ctx: OptionRenderContext): Promise<void> {
  const normalized = query.toLowerCase();
  if (ctx.snapshot.query === normalized && ctx.snapshot.cities[0]) {
    applyCitySelection(ctx.snapshot.cities[0], ctx);
    return;
  }
  const cities = await handleSearch(query, ctx);
  if (cities[0]) {
    applyCitySelection(cities[0], ctx);
  }
}

/** Creates the search DOM controls including responsive input row. */
function createSearchControls(): {
  label: HTMLElement;
  inputRow: HTMLElement;
  field: HTMLInputElement;
  hint: HTMLElement;
  results: HTMLElement;
  geoBtn: HTMLButtonElement;
} {
  const label = createElement('label', 'search-label');
  label.setAttribute('for', 'city-search');
  setText(label, 'Search for your city');

  const inputRow = createElement('div', 'search-input-row');

  const field = createElement('input', 'search-input');
  field.type = 'text';
  field.id = 'city-search';
  field.placeholder = 'e.g., Delhi, London, Beijing…';
  field.setAttribute('autocomplete', 'off');
  field.setAttribute('role', 'combobox');
  field.setAttribute('aria-autocomplete', 'list');
  field.setAttribute('aria-controls', 'search-results');
  field.setAttribute('aria-expanded', 'false');
  field.setAttribute('aria-describedby', 'search-hint');

  const geoBtn = createElement('button', 'geo-btn');
  geoBtn.type = 'button';
  geoBtn.append(createLocationPinIcon(), document.createTextNode(' Use my location'));
  inputRow.append(field, geoBtn);

  const hint = createElement('p', 'search-hint');
  hint.id = 'search-hint';
  setText(hint, `Type at least ${MIN_SEARCH_LENGTH} characters, then pick a city or press Enter`);

  const results = createElement('ul', 'search-results');
  results.id = 'search-results';
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', 'City search results');

  return { label, inputRow, field, hint, results, geoBtn };
}

/** Handles city search and renders result options. */
async function handleSearch(query: string, ctx: OptionRenderContext): Promise<GeocodingResult[]> {
  const { field, listEl, snapshot } = ctx;
  try {
    const cities = await searchCities(query);
    clearChildren(listEl);
    snapshot.query = query.trim().toLowerCase();
    snapshot.cities = cities;
    if (cities.length === 0) {
      renderStatusItem(ctx, 'No cities found', 'search-no-results', true);
      return [];
    }
    for (const city of cities) {
      listEl.appendChild(createCityOption(city, ctx));
    }
    field.setAttribute('aria-expanded', 'true');
    return cities;
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return [];
    }
    clearChildren(listEl);
    snapshot.cities = [];
    renderStatusItem(ctx, 'Search failed. Please try again.', 'search-error', false);
    return [];
  }
}
