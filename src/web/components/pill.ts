/**
 * Shared Pill / Chip primitive component.
 *
 * Used for status badges, filter chips, and category tags.
 */

import { addClasses, createElement, setText } from '../utils/dom.js';

/** Configuration options for the Pill / Chip component. */
export interface PillOptions {
  /** Visible label text inside the pill. */
  readonly text: string;
  /** Visual status or layout variant. */
  readonly variant?:
    | 'default'
    | 'active'
    | 'outline'
    | 'status-good'
    | 'status-moderate'
    | 'status-warning'
    | 'status-alert';
  /** Optional inline SVG icon prepended to the text. */
  readonly icon?: SVGSVGElement;
  /** Whether the pill is an interactive button or a static span. */
  readonly interactive?: boolean;
  /** Selection state when rendered as an interactive button. */
  readonly selected?: boolean;
  /** Accessible label attribute for screen readers. */
  readonly ariaLabel?: string;
  /** Optional extra CSS classes to append. */
  readonly className?: string;
  /** Click event listener callback. */
  readonly onClick?: (event: MouseEvent) => void;
}

/**
 * Creates a typed pill / chip element.
 * @param options - Pill configuration options.
 * @returns Configured HTMLElement (button if interactive, span otherwise).
 */
export function createPill(options: PillOptions): HTMLElement {
  const el = createPillRoot(options);
  applyPillVariant(el, options.variant, options.selected);
  addClasses(el, options.className);
  renderPillContent(el, options);

  if (options.ariaLabel) {
    el.setAttribute('aria-label', options.ariaLabel);
  }
  if (options.onClick) {
    el.addEventListener('click', options.onClick);
  }
  return el;
}

/** Creates either a static span pill or an accessible interactive button pill. */
function createPillRoot(options: PillOptions): HTMLElement {
  if (!options.interactive) {
    return createElement('span', 'pill');
  }
  const btn = createElement('button', 'pill', 'pill-interactive');
  btn.type = 'button';
  btn.setAttribute('aria-pressed', options.selected ? 'true' : 'false');
  return btn;
}

/** Applies variant styling classes to the pill. */
function applyPillVariant(
  el: HTMLElement,
  variant: PillOptions['variant'] = 'default',
  selected = false,
): void {
  el.classList.add(`pill-${variant}`);
  if (selected) {
    el.classList.add('pill-selected');
  }
}

/** Renders the pill's optional icon and text. */
function renderPillContent(el: HTMLElement, options: PillOptions): void {
  if (options.icon) {
    el.appendChild(options.icon);
  }
  const textSpan = createElement('span', 'pill-text');
  setText(textSpan, options.text);
  el.appendChild(textSpan);
}
