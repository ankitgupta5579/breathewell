/**
 * DOM and keyboard navigation helpers for the location search combobox.
 */

import type { GeocodingResult } from '@shared/types.js';

import { clearChildren, createElement, setText } from '../utils/dom.js';
import { formatLocationLabel } from '../utils/formatters.js';

/** Callback invoked when a city option is selected. */
export type LocationCallback = (result: GeocodingResult) => void;

/** Latest city search result snapshot used for Enter selection. */
export interface SearchSnapshot {
  query: string;
  cities: GeocodingResult[];
}

/** Shared DOM and callback bindings for rendered option elements. */
export interface OptionRenderContext {
  readonly field: HTMLInputElement;
  readonly listEl: HTMLElement;
  readonly snapshot: SearchSnapshot;
  readonly onSelect: LocationCallback;
}

/** Clears dropdown options and resets combobox expanded state. */
export function clearSearchResults(
  listEl: HTMLElement,
  field: HTMLInputElement,
  snapshot: SearchSnapshot,
): void {
  clearChildren(listEl);
  snapshot.cities = [];
  field.setAttribute('aria-expanded', 'false');
}

/** Applies a chosen city to the search field, closes options, and notifies listener. */
export function applyCitySelection(city: GeocodingResult, ctx: OptionRenderContext): void {
  ctx.onSelect(city);
  clearSearchResults(ctx.listEl, ctx.field, ctx.snapshot);
  ctx.field.value = formatLocationLabel(city);
}

/** Appends a status list item (empty results or error message) into the results listbox. */
export function renderStatusItem(
  ctx: Pick<OptionRenderContext, 'listEl' | 'field'>,
  message: string,
  className: string,
  asOption: boolean,
): void {
  const li = createElement('li', className);
  if (asOption) {
    li.setAttribute('role', 'option');
  }
  setText(li, message);
  ctx.listEl.appendChild(li);
  ctx.field.setAttribute('aria-expanded', asOption ? 'true' : 'false');
}

/** Moves focus between rendered search result items or back to the search input. */
function focusOptionSibling(
  current: HTMLElement,
  direction: 'next' | 'prev',
  field: HTMLInputElement,
): void {
  const sibling =
    direction === 'next' ? current.nextElementSibling : current.previousElementSibling;
  if (sibling instanceof HTMLElement && sibling.classList.contains('search-result-item')) {
    sibling.focus();
    return;
  }
  if (direction === 'prev') {
    field.focus();
  }
}

/** Handles keyboard navigation and selection on an individual result option. */
function handleOptionKeydown(
  e: KeyboardEvent,
  li: HTMLElement,
  ctx: OptionRenderContext,
  onSelect: () => void,
): void {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onSelect();
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    focusOptionSibling(li, e.key === 'ArrowDown' ? 'next' : 'prev', ctx.field);
    return;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    clearSearchResults(ctx.listEl, ctx.field, ctx.snapshot);
    ctx.field.focus();
  }
}

/** Creates a selectable city option element with click and keyboard support. */
export function createCityOption(city: GeocodingResult, ctx: OptionRenderContext): HTMLElement {
  const li = createElement('li', 'search-result-item');
  li.setAttribute('role', 'option');
  li.setAttribute('tabindex', '0');
  setText(li, formatLocationLabel(city));

  const select = (): void => {
    applyCitySelection(city, ctx);
  };

  li.addEventListener('click', select);
  li.addEventListener('keydown', (e: KeyboardEvent) => {
    handleOptionKeydown(e, li, ctx, select);
  });

  return li;
}
